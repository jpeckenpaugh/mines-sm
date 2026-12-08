//! WebAssembly surface for the `mine-sm` engine.
//!
//! This is a thin adapter, kept out of the core crate so the library stays
//! dependency-free and `no_std`. Build with `scripts/build-wasm.sh` (or
//! `make wasm`), which emits an ES module plus `.wasm` into `dist/wasm/`.
//!
//! ```js
//! import init, { Game } from "./dist/wasm/mine_sm_wasm.js";
//! await init();
//! const game = new Game(42, 10, 1);
//! const code = game.step(27, false); // 1 = valid, 2 = bomb, ...
//! const obs = game.observation();    // Float32Array(64)
//! ```

use mine_sm::{Action, ActionType, BoardState, Rules};
use wasm_bindgen::prelude::*;

const VALID: i32 = 1 << 0;
const BOMB: i32 = 1 << 1;
const TERMINAL: i32 = 1 << 2;
const WON: i32 = 1 << 3;

/// A single deterministic board.
#[wasm_bindgen]
pub struct Game {
    board: BoardState,
}

#[wasm_bindgen]
impl Game {
    /// Create a board. `seed` is a 32-bit value; `max_strikes = 1` is classic.
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32, bombs: u8, max_strikes: u8) -> Game {
        Game {
            board: BoardState::new(
                u64::from(seed),
                bombs,
                Rules {
                    max_strikes: max_strikes.max(1),
                },
            ),
        }
    }

    /// Apply a move. `flag = true` flags the cell instead of revealing it.
    ///
    /// Returns a packed result: bit 0 valid, bit 1 hit a bomb, bit 2 terminal,
    /// bit 3 won; bits 4-7 carry `newly_revealed` (0-15).
    pub fn step(&mut self, cell: u8, flag: bool) -> i32 {
        let action = Action {
            action_type: if flag {
                ActionType::Flag
            } else {
                ActionType::Reveal
            },
            cell,
        };
        let result = self.board.step(action);

        let mut code = i32::from(result.newly_revealed.min(15) << 4);
        if result.valid_move {
            code |= VALID;
        }
        if result.hit_bomb {
            code |= BOMB;
        }
        if result.terminal {
            code |= TERMINAL;
        }
        if result.won {
            code |= WON;
        }
        code
    }

    /// Agent-facing observation, `Float32Array(64)`.
    #[wasm_bindgen(js_name = observation)]
    pub fn observation(&self) -> Vec<f32> {
        let mut out = [0f32; 64];
        self.board.get_observation(&mut out);
        out.to_vec()
    }

    /// Legal reveal targets, `Float32Array(64)` of 0.0 / 1.0.
    #[wasm_bindgen(js_name = actionMask)]
    pub fn action_mask(&self) -> Vec<f32> {
        let mut out = [0f32; 64];
        self.board.get_action_mask(&mut out);
        out.to_vec()
    }

    /// Adjacent-mine count for a cell (ground truth; use only for rendering).
    #[wasm_bindgen(js_name = adjacentCount)]
    pub fn adjacent_count(&self, cell: u8) -> u8 {
        self.board.adj_counts[usize::from(cell).min(63)]
    }

    #[wasm_bindgen(getter, js_name = isTerminal)]
    pub fn is_terminal(&self) -> bool {
        self.board.is_terminal
    }

    #[wasm_bindgen(getter, js_name = isWon)]
    pub fn is_won(&self) -> bool {
        self.board.is_won
    }

    #[wasm_bindgen(getter)]
    pub fn strikes(&self) -> u8 {
        self.board.strikes
    }

    #[wasm_bindgen(getter, js_name = moveCount)]
    pub fn move_count(&self) -> u16 {
        self.board.move_count
    }
}

/// Engine version string, handy as a wasm smoke test.
#[wasm_bindgen]
pub fn version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}
