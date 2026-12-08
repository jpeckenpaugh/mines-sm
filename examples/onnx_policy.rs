//! Evaluate a real ONNX policy checkpoint against the engine.
//!
//! This is the "built-in ONNX policy evaluation example": it loads a policy
//! shipped in [`web/models/`](../web/models), encodes the engine state into
//! the frozen 8-channel feature tensor, runs inference with tract (pure Rust,
//! no native runtime), masks illegal actions, and plays the board to terminal.
//!
//! The default checkpoint is `policy-m2.onnx` from the `mines-livive-net` player — a
//! small convolutional BC policy trained on 8x8/10 boards. Its input is
//! `[1, 8, 8, 8]` float32 and its output is `[1, 64]` logits.
//!
//! Run with:
//!     cargo run --example onnx_policy --features onnx-example
//!     cargo run --example onnx_policy --features onnx-example -- --config my.toml

mod common;

use common::{config_path, encode_features, Config};
use mine_sm::{Action, ActionType, BoardState, Rules};
use tract_onnx::prelude::*;

fn render(board: &BoardState) -> String {
    let mut obs = [0f32; 64];
    board.get_observation(&mut obs);
    let mut out = String::new();
    for row in 0..8 {
        for col in 0..8 {
            let v = obs[row * 8 + col];
            if (v + 2.0).abs() < f32::EPSILON {
                out.push('*');
            } else if (v + 0.5).abs() < f32::EPSILON {
                out.push('F');
            } else if (v + 1.0).abs() < f32::EPSILON {
                out.push('.');
            } else {
                let n = (v * 10.0).round() as u32;
                out.push(char::from_digit(n, 10).unwrap_or('?'));
            }
            out.push(' ');
        }
        out.push('\n');
    }
    out
}

fn main() -> TractResult<()> {
    let cfg = Config::load(&config_path()).unwrap_or_else(|e| {
        eprintln!("{e}");
        std::process::exit(2);
    });
    let model_path = cfg.resolve(&cfg.policy.model);

    println!("model: {}", model_path.display());
    let model = tract_onnx::onnx()
        .model_for_path(&model_path)?
        .into_optimized()?
        .into_runnable()?;

    let rules = Rules {
        max_strikes: cfg.engine.max_strikes.max(1),
    };
    let mut board = BoardState::new(cfg.engine.seed, cfg.engine.bombs, rules);
    println!(
        "board: seed={} bombs={} max_strikes={}\n",
        cfg.engine.seed, cfg.engine.bombs, rules.max_strikes
    );

    let mut mask = [0f32; 64];
    let mut steps = 0usize;
    while !board.is_terminal && steps < cfg.policy.max_steps {
        let features = encode_features(&board, cfg.engine.bombs);
        let input = Tensor::from_shape(&[1, 8, 8, 8], &features)?;
        let outputs = model.run(tvec!(input.into()))?;
        let logits = outputs[0].to_plain_array_view::<f32>()?;

        board.get_action_mask(&mut mask);
        let mut best_cell = None;
        let mut best_logit = f32::NEG_INFINITY;
        for (i, &logit) in logits.iter().enumerate() {
            if mask[i] == 1.0 && logit > best_logit {
                best_logit = logit;
                best_cell = Some(i as u8);
            }
        }
        let Some(cell) = best_cell else { break };

        let result = board.step(Action {
            action_type: ActionType::Reveal,
            cell,
        });
        steps += 1;
        println!(
            "step {steps:>3}: reveal {cell:>2} (logit {best_logit:+.3}) \
             valid={} bomb={} revealed+{}",
            result.valid_move, result.hit_bomb, result.newly_revealed
        );
    }

    println!("\n== final board ==");
    print!("{}", render(&board));
    println!(
        "won={} terminal={} strikes={} moves={}",
        board.is_won, board.is_terminal, board.strikes, board.move_count
    );
    Ok(())
}
