//! Emit the frozen 512-float policy feature tensor for a few boards.
//!
//! Used to regenerate `web/models/feature-goldens.json`, which the Node model check
//! compares against `featurize.js` so the browser encoder cannot drift from the
//! Rust one.
//!
//!     cargo run --example export_features > web/models/feature-goldens.json

mod common;

use common::{config_path, encode_features, Config};
use mine_sm::{Action, ActionType, BoardState, Rules};

fn main() {
    let cfg = Config::load(&config_path()).unwrap_or_else(|e| {
        eprintln!("{e}");
        std::process::exit(2);
    });
    let rules = Rules {
        max_strikes: cfg.engine.max_strikes.max(1),
    };

    // A fixed, deterministic action line that exercises hidden, revealed,
    // flagged, and detonated cells.
    let line: [(ActionType, u8); 5] = [
        (ActionType::Reveal, 27),
        (ActionType::Reveal, 0),
        (ActionType::Flag, 5),
        (ActionType::Reveal, 63),
        (ActionType::Flag, 8),
    ];

    let seeds = [cfg.engine.seed, 7, 123, 9_999];

    println!("{{");
    println!("  \"generated_by\": \"cargo run --example export_features\",");
    println!("  \"bombs\": {},", cfg.engine.bombs);
    println!("  \"max_strikes\": {},", rules.max_strikes);
    let line_json = line
        .iter()
        .map(|(a, c)| {
            let name = match a {
                ActionType::Reveal => "reveal",
                ActionType::Flag => "flag",
            };
            format!("[\"{name}\",{c}]")
        })
        .collect::<Vec<_>>()
        .join(",");
    println!("  \"line\": [{line_json}],");
    println!("  \"boards\": [");

    for (index, seed) in seeds.iter().enumerate() {
        let mut board = BoardState::new(*seed, cfg.engine.bombs, rules);
        for (action_type, cell) in line {
            board.step(Action { action_type, cell });
        }
        let features = encode_features(&board, cfg.engine.bombs);

        let values = features
            .iter()
            .map(|v| format!("{v:.8}"))
            .collect::<Vec<_>>()
            .join(",");

        println!("    {{");
        println!("      \"seed\": {seed},");
        println!("      \"features\": [{values}]");
        println!("    }}{}", if index + 1 == seeds.len() { "" } else { "," });
    }

    println!("  ]");
    println!("}}");
}
