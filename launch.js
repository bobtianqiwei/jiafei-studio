// launch.js developed by Bob Tianqi Wei
const { spawn } = require('node:child_process')
const { homedir } = require('node:os')

spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  `--user-data-dir=${homedir()}/Library/Application Support/Jiafei Studio/Chrome`,
  '--no-first-run',
  '--no-default-browser-check',
  '--autoplay-policy=no-user-gesture-required',
  `--app=${process.argv.at(-1)}`,
], { detached: true, stdio: 'ignore' }).unref()
