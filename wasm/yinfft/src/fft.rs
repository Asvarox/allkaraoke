// SPDX-License-Identifier: GPL-3.0-or-later
//! Small FFT for the power of two buffers yinfft works with.

/// In-place iterative radix-2 complex FFT with precomputed twiddles and bit-reversal table.
pub struct Fft {
    size: usize,
    cos: Vec<f32>,
    sin: Vec<f32>,
    bit_reverse: Vec<usize>,
}

impl Fft {
    pub fn new(size: usize) -> Self {
        assert!(
            size.is_power_of_two() && size >= 2,
            "FFT size must be a power of two"
        );
        let bits = size.trailing_zeros();
        let half = size / 2;
        let angle = |k: usize| -2.0 * std::f64::consts::PI * k as f64 / size as f64;
        Self {
            size,
            cos: (0..half).map(|k| angle(k).cos() as f32).collect(),
            sin: (0..half).map(|k| angle(k).sin() as f32).collect(),
            bit_reverse: (0..size)
                .map(|i| i.reverse_bits() >> (usize::BITS - bits))
                .collect(),
        }
    }

    pub fn process(&self, re: &mut [f32], im: &mut [f32]) {
        let n = self.size;
        for i in 0..n {
            let j = self.bit_reverse[i];
            if i < j {
                re.swap(i, j);
                im.swap(i, j);
            }
        }

        let mut len = 2;
        while len <= n {
            let half = len / 2;
            let step = n / len;
            for start in (0..n).step_by(len) {
                for k in 0..half {
                    let (wr, wi) = (self.cos[k * step], self.sin[k * step]);
                    let (a, b) = (start + k, start + k + half);
                    let tr = re[b] * wr - im[b] * wi;
                    let ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr;
                    im[b] = im[a] - ti;
                    re[a] += tr;
                    im[a] += ti;
                }
            }
            len <<= 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_naive_dft() {
        let n = 64;
        let input: Vec<f32> = (0..n).map(|i| ((i * 7 % 13) as f32 - 6.0) / 6.0).collect();
        let (mut re, mut im) = (input.clone(), vec![0.0; n]);
        Fft::new(n).process(&mut re, &mut im);

        for k in 0..n {
            let (mut er, mut ei) = (0.0f64, 0.0f64);
            for (j, x) in input.iter().enumerate() {
                let a = -2.0 * std::f64::consts::PI * (j * k) as f64 / n as f64;
                er += *x as f64 * a.cos();
                ei += *x as f64 * a.sin();
            }
            assert!((re[k] as f64 - er).abs() < 1e-4 && (im[k] as f64 - ei).abs() < 1e-4);
        }
    }
}
