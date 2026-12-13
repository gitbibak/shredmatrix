import { afterEach, describe, expect, it, vi } from 'vitest';

function fakeAudioContext() {
  const created = [];
  class FakeContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
      this.resume = vi.fn(() => { this.state = 'running'; return Promise.resolve(); });
      created.push(this);
    }
    createBuffer() { return {}; }
    createBufferSource() { return { connect: vi.fn(), start: vi.fn() }; }
    createOscillator() { return { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), frequency: {} }; }
    createGain() { return { connect: vi.fn(), gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() } }; }
  }
  return { FakeContext, created };
}

describe('workout timer sound', () => {
  afterEach(() => {
    vi.resetModules();
    delete window.AudioContext;
  });

  it('unlocks one shared context on a tap and reuses it when the timer ends', async () => {
    const { FakeContext, created } = fakeAudioContext();
    window.AudioContext = FakeContext;
    const { playTimerSound, unlockTimerSound } = await import('./workoutSound');

    unlockTimerSound();
    expect(created).toHaveLength(1);
    expect(created[0].resume).toHaveBeenCalled();

    playTimerSound('tick');
    playTimerSound('end');
    expect(created).toHaveLength(1);
  });

  it('does nothing when the browser has no Web Audio', async () => {
    const { playTimerSound, unlockTimerSound } = await import('./workoutSound');
    expect(() => { unlockTimerSound(); playTimerSound('end'); }).not.toThrow();
  });
});
