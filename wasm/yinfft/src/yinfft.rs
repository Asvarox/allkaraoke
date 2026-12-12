// SPDX-License-Identifier: GPL-3.0-or-later
use crate::fft::Fft;

// Outer/middle ear transfer function, sampled at these frequencies (Hz, dB)
const FREQS: [f32; 34] = [
    0., 20., 25., 31.5, 40., 50., 63., 80., 100., 125., 160., 200., 250., 315., 400., 500., 630.,
    800., 1000., 1250., 1600., 2000., 2500., 3150., 4000., 5000., 6300., 8000., 9000., 10000.,
    12500., 15000., 20000., 25100.,
];
const WEIGHTS: [f32; 34] = [
    -75.8, -70.1, -60.8, -52.1, -44.2, -37.5, -31.3, -25.6, -20.9, -16.5, -12.6, -9.60, -7.00,
    -4.70, -3.00, -1.80, -0.80, -0.20, -0.00, 0.50, 1.60, 3.20, 5.40, 7.80, 8.10, 5.30, -2.40,
    -11.1, -12.8, -12.2, -7.40, -17.8, -17.8, -17.8,
];

const DEFAULT_TOLERANCE: f32 = 0.85;
/// Periods shorter than this (in Hz) get an extra octave-error check
const SHORT_PERIOD_FREQUENCY: f32 = 1300.0;

/// Equivalent of `aubio_pitchyinfft_t`.
pub struct YinFft {
    pub tolerance: f32,
    size: usize,
    short_period: usize,
    fft: Fft,
    window: Vec<f32>,
    weight: Vec<f32>,
    re: Vec<f32>,
    im: Vec<f32>,
    sqrmag: Vec<f32>,
    yin: Vec<f32>,
}

impl YinFft {
    pub fn new(size: usize, sample_rate: f32) -> Self {
        let half = size / 2 + 1;
        Self {
            tolerance: DEFAULT_TOLERANCE,
            size,
            short_period: (sample_rate / SHORT_PERIOD_FREQUENCY).round() as usize,
            fft: Fft::new(size),
            window: hanningz(size),
            weight: spectral_weights(half, size, sample_rate),
            re: vec![0.0; size],
            im: vec![0.0; size],
            sqrmag: vec![0.0; size],
            yin: vec![0.0; half],
        }
    }

    /// Returns the detected period in samples (fractional) or 0 when no pitch was found.
    pub fn detect(&mut self, input: &[f32]) -> f32 {
        let n = self.size;
        let half = n / 2;

        for ((re, x), w) in self.re.iter_mut().zip(&input[..n]).zip(&self.window) {
            *re = x * w;
        }
        self.im.fill(0.0);
        self.fft.process(&mut self.re, &mut self.im);

        // Weighted squared magnitude spectrum, mirrored so the next FFT gives the autocorrelation
        for l in 0..=half {
            let mag = (self.re[l] * self.re[l] + self.im[l] * self.im[l]) * self.weight[l];
            self.sqrmag[l] = mag;
            if l > 0 && l < half {
                self.sqrmag[n - l] = mag;
            }
        }
        let sum = 2.0 * self.sqrmag[..=half].iter().sum::<f32>();

        self.re.copy_from_slice(&self.sqrmag);
        self.im.fill(0.0);
        self.fft.process(&mut self.re, &mut self.im);

        // Difference function and its cumulative mean normalisation
        self.yin[0] = 1.0;
        let mut running_sum = 0.0;
        for tau in 1..self.yin.len() {
            let diff = sum - self.re[tau];
            running_sum += diff;
            self.yin[tau] = if running_sum != 0.0 {
                diff * tau as f32 / running_sum
            } else {
                1.0
            };
        }

        let tau = min_element(&self.yin);
        if self.yin[tau] >= self.tolerance {
            return 0.0;
        }
        if tau > self.short_period {
            return quadratic_peak_pos(&self.yin, tau);
        }
        // Check for (unlikely) octave doubling in higher frequencies
        let half_period = tau / 2;
        let peak = if self.yin[half_period] < self.tolerance {
            half_period
        } else {
            tau
        };
        quadratic_peak_pos(&self.yin, peak)
    }
}

fn hanningz(size: usize) -> Vec<f32> {
    (0..size)
        .map(|i| 0.5 * (1.0 - (2.0 * std::f32::consts::PI * i as f32 / size as f32).cos()))
        .collect()
}

/// Linear (in dB) interpolation of the ear transfer function, converted to linear gain.
fn spectral_weights(length: usize, size: usize, sample_rate: f32) -> Vec<f32> {
    let last = FREQS.len() - 1;
    let mut j = 1;
    (0..length)
        .map(|i| {
            let freq = i as f32 / size as f32 * sample_rate;
            while j < last && freq > FREQS[j] {
                j += 1;
            }
            let (f0, f1) = (FREQS[j - 1], FREQS[j]);
            let (a0, a1) = (WEIGHTS[j - 1], WEIGHTS[j]);
            let db = if f0 == f1 {
                a0
            } else if f0 == 0.0 {
                (a1 - a0) / f1 * freq + a0
            } else {
                (a1 - a0) / (f1 - f0) * freq + (a0 - (a1 - a0) / (f1 / f0 - 1.0))
            };
            10f32.powf(db / 20.0)
        })
        .collect()
}

/// Index of the minimum, preferring the last one on ties (same as aubio's `fvec_min_elem`).
fn min_element(values: &[f32]) -> usize {
    let mut pos = 0;
    let mut min = values[0];
    for (i, &value) in values.iter().enumerate() {
        if value <= min {
            pos = i;
            min = value;
        }
    }
    pos
}

fn quadratic_peak_pos(values: &[f32], pos: usize) -> f32 {
    if pos == 0 || pos == values.len() - 1 {
        return pos as f32;
    }
    let (s0, s1, s2) = (values[pos - 1], values[pos], values[pos + 1]);
    pos as f32 + 0.5 * (s0 - s2) / (s0 - 2.0 * s1 + s2)
}
