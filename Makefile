# Local workflow. Everything here also runs in the Docker build environment.
#
#   make test         # default Rust suite
#   make check        # fmt + clippy + tests + browser conformance
#   make exhaustive   # #[ignore]d full-enumeration suites
#   make onnx         # run the ONNX policy example
#   make python       # pinned Python fixture check (uv + Python 3.12)
#   make wasm         # build the engine for wasm32-unknown-unknown
#   make serve        # serve + open the browser harness at :8080
#   make play         # same, via docker compose
#   make build-env    # run the fast CI gate inside the build container
#   make ci-full      # build container: exhaustive + ONNX example as well

CARGO   ?= cargo
PORT    ?= 8080
CONFIG  ?= examples/config/default.toml
COMPOSE ?= docker compose -f docker/compose.yaml

.PHONY: all check fmt clippy test js exhaustive onnx python wasm serve play stop \
        build-env ci-full banner demo-gif clean

all: check

check: fmt clippy test js

fmt:
	$(CARGO) fmt --all -- --check

clippy:
	$(CARGO) clippy --workspace --all-targets -- -D warnings

test:
	$(CARGO) test --workspace --all-targets

js:
	node tools/check-js.js
	node tools/check-models.js

exhaustive:
	$(CARGO) test --release -- --ignored

onnx:
	$(CARGO) run --example onnx_policy --features onnx-example -- --config $(CONFIG)

python:
	uv --project tools/python run --frozen tools/python/fixture_report.py

banner:
	npm --prefix tools run banner

demo-gif:
	./tools/make-demo-gif.sh

wasm:
	./tools/build-wasm.sh

serve:
	python3 tools/serve.py --port $(PORT)

play:
	$(COMPOSE) up --build -d play
	@python3 -c "import webbrowser; webbrowser.open('http://localhost:8080')"
	@echo "playing at http://localhost:8080 (stop with 'make stop')"

stop:
	$(COMPOSE) down

build-env:
	$(COMPOSE) run --rm build

ci-full:
	$(COMPOSE) run --rm build ci-full

clean:
	$(CARGO) clean
	rm -rf dist tools/python/.venv
