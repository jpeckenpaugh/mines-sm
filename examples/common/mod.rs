//! Shared helpers for the std examples.
//!
//! The examples are plain binaries (the library itself is `no_std`): this
//! module loads the checked-in run parameters and mirrors the frozen policy
//! feature encoder used by the ONNX player.

#![allow(dead_code)]

use std::path::{Path, PathBuf};

use mine_sm::BoardState;

/// Run parameters, loaded from `examples/config/default.toml` unless `--config` is
/// passed. Keeping them in a file means examples can be re-run without edits.
#[derive(Debug, serde::Deserialize)]
pub struct Config {
    pub engine: EngineConfig,
    #[serde(default)]
    pub policy: PolicyConfig,
}

#[derive(Debug, serde::Deserialize)]
pub struct EngineConfig {
    pub seed: u64,
    pub bombs: u8,
    #[serde(default = "one")]
    pub max_strikes: u8,
}

#[derive(Debug, serde::Deserialize)]
pub struct PolicyConfig {
    #[serde(default = "default_model")]
    pub model: String,
    #[serde(default = "default_max_steps")]
    pub max_steps: usize,
}

impl Default for PolicyConfig {
    fn default() -> Self {
        Self {
            model: default_model(),
            max_steps: default_max_steps(),
        }
    }
}

fn one() -> u8 {
    1
}

fn default_model() -> String {
    "web/models/policy-m2.onnx".to_string()
}

fn default_max_steps() -> usize {
    300
}

impl Config {
    /// Load a config file, resolving relative paths against the crate root so
    /// `cargo run --example ...` works from any directory.
    pub fn load(path: &Path) -> Result<Self, String> {
        let text = std::fs::read_to_string(path)
            .map_err(|e| format!("cannot read {}: {e}", path.display()))?;
        toml::from_str(&text).map_err(|e| format!("cannot parse {}: {e}", path.display()))
    }

    /// Absolute path for a config-relative file (e.g. the ONNX model).
    pub fn resolve(&self, relative: &str) -> PathBuf {
        let candidate = Path::new(relative);
        if candidate.is_absolute() {
            candidate.to_path_buf()
        } else {
            Path::new(env!("CARGO_MANIFEST_DIR")).join(candidate)
        }
    }
}

/// Parse `--config <path>` from the process arguments.
pub fn config_path() -> PathBuf {
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        if arg == "--config" {
            if let Some(path) = args.next() {
                return PathBuf::from(path);
            }
        }
    }
    Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/config/default.toml")
}

/// Frozen 8-channel feature tensor for the 8x8 policy, in NCHW order
/// (`[1, 8, 8, 8]`, index `channel * 64 + row * 8 + col`).
///
/// Channels, matching the browser player and `tools/fixtures` reference:
///   0 hidden, 1 revealed, 2 flagged, 3 adj-count/8, 4 revealed-empty,
///   5 mines-remaining/hidden-count, 6 revealed-count/64, 7 constant 1.
pub fn encode_features(board: &BoardState, num_mines: u8) -> [f32; 512] {
    let mut out = [0f32; 512];

    let revealed_count = board.revealed_mask.count_ones();
    let flagged_count = board.flagged_mask.count_ones();
    let hidden_mask = !(board.revealed_mask | board.flagged_mask);
    let hidden_count = hidden_mask.count_ones();

    let mines_remaining = f32::from(num_mines.saturating_sub(flagged_count as u8));
    let hidden_denom = hidden_count.max(1) as f32;
    let ch5 = mines_remaining / hidden_denom;
    let ch6 = revealed_count as f32 / 64.0;

    for cell in 0..64u8 {
        let bit = 1u64 << cell;
        let i = cell as usize;
        let revealed = board.revealed_mask & bit != 0;
        let flagged = board.flagged_mask & bit != 0;
        let hidden = hidden_mask & bit != 0;
        let count = if revealed {
            board.adj_counts[i]
        } else {
            0 // never leak adjacency for hidden cells
        };

        out[i] = if hidden { 1.0 } else { 0.0 };
        out[64 + i] = if revealed { 1.0 } else { 0.0 };
        out[128 + i] = if flagged { 1.0 } else { 0.0 };
        out[192 + i] = f32::from(count) / 8.0;
        out[256 + i] = if revealed && count == 0 { 1.0 } else { 0.0 };
        out[320 + i] = ch5;
        out[384 + i] = ch6;
        out[448 + i] = 1.0;
    }

    out
}
