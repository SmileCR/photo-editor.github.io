'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PIXELS = 1024 * 1024;
const RGB_CHANNELS = 4;

function nowMs() {
  return Number(process.hrtime.bigint()) / 1e6;
}

function makeDelta(before, after) {
  const starts = [];
  const lengths = [];
  let changed = 0;
  for (let i = 0; i < before.length;) {
    if (before[i] === after[i]) {
      i++;
      continue;
    }
    const start = i++;
    while (i < before.length && before[i] !== after[i]) i++;
    starts.push(start);
    lengths.push(i - start);
    changed += i - start;
  }

  const oldBytes = new Uint8Array(changed);
  const newBytes = new Uint8Array(changed);
  let offset = 0;
  for (let run = 0; run < starts.length; run++) {
    const start = starts[run];
    const length = lengths[run];
    oldBytes.set(before.subarray(start, start + length), offset);
    newBytes.set(after.subarray(start, start + length), offset);
    offset += length;
  }
  return {
    starts: Uint32Array.from(starts),
    lengths: Uint32Array.from(lengths),
    oldBytes,
    newBytes,
    byteLength: starts.length * 8 + changed * 2,
    changedBytes: changed,
    runCount: starts.length,
  };
}

function applyDelta(state, delta, forward) {
  const source = forward ? delta.newBytes : delta.oldBytes;
  let offset = 0;
  for (let run = 0; run < delta.starts.length; run++) {
    const start = delta.starts[run];
    const length = delta.lengths[run];
    state.set(source.subarray(offset, offset + length), start);
    offset += length;
  }
}

class SnapshotHistory {
  constructor(initial) {
    this.state = initial.slice();
    this.undoStack = [];
    this.redoStack = [];
    this.commitMs = [];
  }

  commit(next) {
    const start = nowMs();
    this.undoStack.push(this.state.slice());
    this.redoStack = [];
    this.state.set(next);
    this.commitMs.push(nowMs() - start);
  }

  undo() {
    const start = nowMs();
    if (this.undoStack.length) {
      this.redoStack.push(this.state.slice());
      this.state = this.undoStack.pop();
    }
    return nowMs() - start;
  }

  redo() {
    const start = nowMs();
    if (this.redoStack.length) {
      this.undoStack.push(this.state.slice());
      this.state = this.redoStack.pop();
    }
    return nowMs() - start;
  }

  retainedBytes() {
    return [...this.undoStack, ...this.redoStack].reduce((n, item) => n + item.byteLength, 0);
  }
}

class DeltaHistory {
  constructor(initial) {
    this.state = initial.slice();
    this.undoStack = [];
    this.redoStack = [];
    this.commitMs = [];
  }

  commit(next) {
    const start = nowMs();
    this.undoStack.push(makeDelta(this.state, next));
    this.redoStack = [];
    this.state.set(next);
    this.commitMs.push(nowMs() - start);
  }

  undo() {
    const start = nowMs();
    if (this.undoStack.length) {
      const delta = this.undoStack.pop();
      applyDelta(this.state, delta, false);
      this.redoStack.push(delta);
    }
    return nowMs() - start;
  }

  redo() {
    const start = nowMs();
    if (this.redoStack.length) {
      const delta = this.redoStack.pop();
      applyDelta(this.state, delta, true);
      this.undoStack.push(delta);
    }
    return nowMs() - start;
  }

  retainedBytes() {
    return [...this.undoStack, ...this.redoStack].reduce((n, item) => n + item.byteLength, 0);
  }
}

function assertEqual(a, b, label) {
  if (a.length !== b.length) throw new Error(label + ': state length mismatch');
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) throw new Error(label + ': state mismatch at byte ' + i);
  }
}

function rectangle(state, x, y, width, height, value, channels = 1) {
  const next = state.slice();
  const plane = state.length / channels;
  const imageWidth = Math.sqrt(PIXELS);
  for (let row = y; row < y + height; row++) {
    for (let col = x; col < x + width; col++) {
      for (let channel = 0; channel < channels; channel++) {
        next[channel * plane + row * imageWidth + col] = value;
      }
    }
  }
  return next;
}

function sparseAlpha(state, every, value) {
  const next = state.slice();
  for (let i = 0; i < PIXELS; i += every) next[i] = value;
  return next;
}

function haloCorrection(state, every) {
  const next = state.slice();
  for (let pixel = 0; pixel < PIXELS; pixel += every) {
    const start = PIXELS + pixel * RGB_CHANNELS;
    next[start] = 18;
    next[start + 1] = 22;
    next[start + 2] = 26;
    next[start + 3] = 255;
  }
  return next;
}

function makeInitial(channels) {
  const state = new Uint8Array(PIXELS * channels);
  state.fill(255, 0, PIXELS);
  return state;
}

function runSingle(label, initial, makeNext) {
  const next = makeNext(initial);
  const changedBytes = makeDelta(initial, next).changedBytes;
  const result = {};
  for (const [name, History] of [['snapshot', SnapshotHistory], ['delta', DeltaHistory]]) {
    const history = new History(initial);
    history.commit(next);
    const retainedBytes = history.retainedBytes();
    const beforeUndo = history.state.slice();
    const undoMs = history.undo();
    assertEqual(history.state, initial, label + ' ' + name + ' undo');
    const redoMs = history.redo();
    assertEqual(history.state, beforeUndo, label + ' ' + name + ' redo');
    result[name] = {
      retainedBytes,
      commitMs: history.commitMs[0],
      undoMs,
      redoMs,
    };
  }
  return { label, changedBytes, result };
}

function runTwentyOperations() {
  const initial = makeInitial(1);
  const steps = [];
  let next = initial;
  for (let n = 0; n < 20; n++) {
    if (n % 5 === 0) next = rectangle(next, 120 + n * 2, 160, 24, 24, n % 2 ? 255 : 0);
    else if (n % 5 === 1) next = rectangle(next, 280, 250 + n, 360, 190, 0);
    else if (n % 5 === 2) next = sparseAlpha(next, 71 + n, 128);
    else if (n % 5 === 3) next = rectangle(next, 120 + n * 2, 160, 24, 24, 255);
    else next = sparseAlpha(next, 103 + n, 200);
    steps.push(next);
  }

  const result = {};
  for (const [name, History] of [['snapshot', SnapshotHistory], ['delta', DeltaHistory]]) {
    const history = new History(initial);
    for (const state of steps) history.commit(state);
    const retainedBytes = history.retainedBytes();
    const undoMs = [];
    const redoMs = [];
    for (let i = steps.length - 1; i >= 0; i--) {
      undoMs.push(history.undo());
      assertEqual(history.state, i ? steps[i - 1] : initial, name + ' undo ' + i);
    }
    for (let i = 0; i < steps.length; i++) {
      redoMs.push(history.redo());
      assertEqual(history.state, steps[i], name + ' redo ' + i);
    }
    result[name] = {
      retainedBytes,
      totalCommitMs: history.commitMs.reduce((a, b) => a + b, 0),
      meanUndoMs: undoMs.reduce((a, b) => a + b, 0) / undoMs.length,
      meanRedoMs: redoMs.reduce((a, b) => a + b, 0) / redoMs.length,
      maxUndoMs: Math.max(...undoMs),
      maxRedoMs: Math.max(...redoMs),
    };
  }
  return { label: '20 mixed alpha operations', result };
}

const alpha = makeInitial(1);
const rgb = makeInitial(1 + RGB_CHANNELS);
const singleCases = [
  ['small brush stroke', alpha, s => rectangle(s, 500, 500, 32, 32, 0)],
  ['large brush stroke', alpha, s => rectangle(s, 230, 230, 500, 420, 0)],
  ['dense erase', alpha, s => rectangle(s, 100, 100, 680, 420, 0)],
  ['restore', sparseAlpha(alpha, 257, 0), s => sparseAlpha(s, 257, 255)],
  ['edge refinement', alpha, s => sparseAlpha(s, 83, 192)],
  ['RGB halo removal', rgb, s => haloCorrection(s, 97)],
];

const report = {
  prototype: 'run-length typed-array deltas versus full-state snapshots',
  dimensions: { width: 1024, height: 1024, alphaBytes: PIXELS, alphaPlusRGBBytes: PIXELS * (1 + RGB_CHANNELS) },
  memoryEstimateAt16MP: {
    alphaSnapshotPerOperationBytes: 16_000_000,
    alphaSnapshot20OperationsBytes: 16_000_000 * 20,
    alphaPlusRGBSnapshotPerOperationBytes: 16_000_000 * 5,
    alphaPlusRGBSnapshot20OperationsBytes: 16_000_000 * 5 * 20,
  },
  cases: singleCases.map(([label, initial, makeNext]) => runSingle(label, initial, makeNext)),
  twentyOperations: runTwentyOperations(),
};

const outPath = process.argv[2] || path.join(__dirname, 'delta-history-results.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ outPath, cases: report.cases, twentyOperations: report.twentyOperations, memoryEstimateAt16MP: report.memoryEstimateAt16MP }, null, 2));
