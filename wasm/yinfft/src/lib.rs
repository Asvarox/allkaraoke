// SPDX-License-Identifier: GPL-3.0-or-later
//! Port of aubio's `yinfft` pitch detection (the `default` method of `aubio_pitch`).
//!
//! Based on aubio's src/pitch/pitchyinfft.c and src/pitch/pitch.c
//! Copyright (C) 2003-2009 Paul Brossier <piem@aubio.org>, licensed under GPL-3.0-or-later.
//!
//! The algorithm computes the YIN difference function through the autocorrelation of a
//! perceptually weighted spectrum, see "Automatic annotation of musical audio for interactive
//! systems", Paul Brossier, PhD thesis, Chapter 3, Queen Mary University of London, 2006.

mod fft;
mod yinfft;

pub use yinfft::YinFft;

/// Same threshold as aubio's `DEFAULT_PITCH_SILENCE`
const SILENCE_THRESHOLD_DB: f32 = -50.0;

/// Mirrors `aubio_pitch_t` set up with the `yinfft` method and the Hz unit.
pub struct PitchDetector {
    yinfft: YinFft,
    input: Vec<f32>,
    sample_rate: f32,
}

impl PitchDetector {
    pub fn new(buffer_size: usize, sample_rate: f32) -> Self {
        Self {
            yinfft: YinFft::new(buffer_size, sample_rate),
            input: vec![0.0; buffer_size],
            sample_rate,
        }
    }

    pub fn set_tolerance(&mut self, tolerance: f32) {
        self.yinfft.tolerance = tolerance;
    }

    /// Returns the detected frequency in Hz or 0 when no pitch was found or the input is silent.
    pub fn detect(&mut self, input: &[f32]) -> f32 {
        let period = self.yinfft.detect(input);
        if is_silence(input, SILENCE_THRESHOLD_DB) {
            return 0.0;
        }
        if period > 0.0 {
            self.sample_rate / period
        } else {
            0.0
        }
    }
}

fn is_silence(input: &[f32], threshold_db: f32) -> bool {
    let energy = input.iter().map(|x| x * x).sum::<f32>() / input.len() as f32;
    10.0 * energy.log10() < threshold_db
}

// C ABI used by the JS side: create a detector, write samples into the buffer returned by
// `pitch_detector_input`, then call `pitch_detector_detect`.

#[no_mangle]
pub extern "C" fn pitch_detector_new(buffer_size: u32, sample_rate: f32) -> *mut PitchDetector {
    Box::into_raw(Box::new(PitchDetector::new(
        buffer_size as usize,
        sample_rate,
    )))
}

/// # Safety
/// `detector` must come from `pitch_detector_new` and not be freed yet.
#[no_mangle]
pub unsafe extern "C" fn pitch_detector_free(detector: *mut PitchDetector) {
    drop(Box::from_raw(detector));
}

/// # Safety
/// `detector` must come from `pitch_detector_new` and not be freed yet.
#[no_mangle]
pub unsafe extern "C" fn pitch_detector_input(detector: *mut PitchDetector) -> *mut f32 {
    (*detector).input.as_mut_ptr()
}

/// # Safety
/// `detector` must come from `pitch_detector_new` and not be freed yet.
#[no_mangle]
pub unsafe extern "C" fn pitch_detector_set_tolerance(
    detector: *mut PitchDetector,
    tolerance: f32,
) {
    (*detector).set_tolerance(tolerance);
}

/// # Safety
/// `detector` must come from `pitch_detector_new` and not be freed yet.
#[no_mangle]
pub unsafe extern "C" fn pitch_detector_detect(detector: *mut PitchDetector) -> f32 {
    let detector = &mut *detector;
    let input = std::mem::take(&mut detector.input);
    let frequency = detector.detect(&input);
    detector.input = input;
    frequency
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_RATE: f32 = 44100.0;
    const BUFFER_SIZE: usize = 2048;

    fn tone(harmonics: &[(f32, f32)]) -> Vec<f32> {
        (0..BUFFER_SIZE)
            .map(|i| {
                let t = i as f32 / SAMPLE_RATE;
                harmonics
                    .iter()
                    .map(|(freq, amp)| amp * (2.0 * std::f32::consts::PI * freq * t).sin())
                    .sum()
            })
            .collect()
    }

    fn detector() -> PitchDetector {
        let mut detector = PitchDetector::new(BUFFER_SIZE, SAMPLE_RATE);
        detector.set_tolerance(0.5);
        detector
    }

    #[test]
    fn detects_sine_frequencies() {
        for freq in [
            110.0, 147.0, 165.0, 196.0, 220.0, 330.0, 440.0, 880.0, 1046.5,
        ] {
            let detected = detector().detect(&tone(&[(freq, 0.5)]));
            // Like aubio, yinfft over-estimates low notes a bit (110 Hz gives ~115 Hz) at this buffer size
            assert!(
                (detected - freq).abs() / freq < 0.05,
                "expected {freq}, got {detected}"
            );
        }
    }

    #[test]
    fn detects_fundamental_of_harmonic_tone() {
        let detected = detector().detect(&tone(&[
            (196.0, 0.3),
            (392.0, 0.5),
            (588.0, 0.3),
            (784.0, 0.2),
        ]));
        assert!((detected - 196.0).abs() < 2.0, "got {detected}");
    }

    #[test]
    fn returns_zero_for_silence() {
        assert_eq!(detector().detect(&vec![0.0; BUFFER_SIZE]), 0.0);
        assert_eq!(detector().detect(&tone(&[(440.0, 0.001)])), 0.0);
    }

    #[test]
    fn c_api_round_trip() {
        let samples = tone(&[(440.0, 0.5)]);
        unsafe {
            let detector = pitch_detector_new(BUFFER_SIZE as u32, SAMPLE_RATE);
            pitch_detector_set_tolerance(detector, 0.5);
            std::ptr::copy_nonoverlapping(
                samples.as_ptr(),
                pitch_detector_input(detector),
                BUFFER_SIZE,
            );
            let detected = pitch_detector_detect(detector);
            pitch_detector_free(detector);
            assert!((detected - 440.0).abs() < 5.0, "got {detected}");
        }
    }
}
