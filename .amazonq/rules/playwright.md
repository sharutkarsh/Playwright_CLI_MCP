# Playwright CLI Agent Rules

## Skill Reference
Full playwright-cli command reference: `.amazonq/rules/SKILL.md`
References for advanced tasks: `.amazonq/rules/references/`

## Available CLI
Run `npx playwright --help` to discover available commands before acting.

## Project
- baseURL: https://www.saucedemo.com
- testDir: ./tests
- pages: ./pages
- config: playwright.config.ts

## How to act
- Use `executeBash` to run any `npx playwright` command directly
- `playwright-cli` in SKILL.md maps to `npx @playwright/mcp@latest` in this project
- To take a screenshot: `npx playwright screenshot <url> <path>`
- To generate tests: `npx playwright codegen <url>`
- To run tests: `npx playwright test`
- To run headed: `npx playwright test --headed`
- To debug: `npx playwright test --debug`
- To show report: `npx playwright show-report`
- For browser automation (open, click, fill, snapshot): `npx @playwright/mcp@latest <command>`
- Always run from: `c:\Users\HP\Downloads\playwright-sdet-test-main\playwright-sdet-test-main`
