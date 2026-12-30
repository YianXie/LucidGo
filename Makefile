# Makefile for LucidGo project

.PHONY: help setup install test lint format security ci-local run-all clean

# Default target
help:
	@echo "Available commands:"
	@echo "  setup        - One-time setup: install everything, clone LucidTree, download models"
	@echo "  install      - Install all dependencies"
	@echo "  test         - Run all tests"
	@echo "  lint         - Run linting checks"
	@echo "  format       - Format code"
	@echo "  security     - Run security checks"
	@echo "  ci-local     - Run all CI checks locally"
	@echo "  run-all      - Run all servers in this terminal (Ctrl-C stops all)"
	@echo "  clean        - Clean up generated files"

# One-time local setup (see scripts/setup.sh); then `make run-all`
setup:
	@./scripts/setup.sh

# Install dependencies
install:
	@echo "Installing backend dependencies..."
	cd backend && uv sync --dev
	@echo "Installing frontend dependencies..."
	cd frontend && npm install

# Run tests
test:
	@echo "Running Django tests..."
	cd backend && uv run python manage.py test
	@echo "Running frontend tests..."
	cd frontend && npm test

# Run linting
lint:
	@echo "Running backend linting..."
	cd backend && uv run ruff check .
	@echo "Running frontend linting..."
	cd frontend && npm run lint

# Format code
format:
	@echo "Formatting backend code..."
	cd backend && uv run ruff format . && uv run isort .
	@echo "Formatting frontend code..."
	cd frontend && npx prettier . --write --ignore-path .prettierignore

# Run security checks
security:
	@echo "Running backend security checks..."
	cd backend && uv run pip-audit --ignore-vuln CVE-2026-3219 && uv run bandit -c pyproject.toml -r .
	@echo "Running frontend security checks..."
	cd frontend && npm audit

# Run all CI checks locally
ci-local:
	@./scripts/ci-local.sh

# Run backend, frontend and LucidTree together in this terminal (Ctrl-C stops all)
run-all:
	@./scripts/run-all.sh

# Clean up generated files
clean:
	@echo "Cleaning up generated files..."
	find . -type d -name "__pycache__" -exec rm -rf {} +
	find . -type f -name "*.pyc" -delete
	cd frontend && rm -rf dist node_modules/.vite