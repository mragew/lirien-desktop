'use strict';

const { EventEmitter } = require('node:events');

function fakeSpawnFactory() {
  const children = [];
  let active = 0;
  let maxActive = 0;
  const spawnProcess = (command, args) => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    child.killed = false;
    child.command = command;
    child.args = args;
    child.kill = () => {
      if (!child.killed) {
        child.killed = true;
        setImmediate(() => child.emit('close', null));
      }
      return true;
    };
    child.once('close', () => { active = Math.max(0, active - 1); });
    active += 1;
    maxActive = Math.max(maxActive, active);
    children.push(child);
    return child;
  };
  return { children, spawnProcess, getMaxActive: () => maxActive };
}

module.exports = { fakeSpawnFactory };
