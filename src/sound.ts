/** The same noise every time. Random noise made some ticks twice as strong as others. */
function steadyNoise(): () => number {
  let seed = 1425420;
  return () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
}

/** One tiny, crisp tick. A snapshot still works where sound does not. */
export function playTick(): void {
  try {
    const context = new AudioContext(), length = Math.round(context.sampleRate * 0.018);
    const buffer = context.createBuffer(1, length, context.sampleRate), samples = buffer.getChannelData(0), next = steadyNoise();
    for (let index = 0; index < length; index++) samples[index] = next() * Math.exp(-index / (context.sampleRate * 0.003));
    const noise = new AudioBufferSourceNode(context, { buffer });
    noise.connect(new BiquadFilterNode(context, { type: "bandpass", frequency: 4200, Q: 1.5 }))
      .connect(new GainNode(context, { gain: 0.55 })).connect(context.destination);
    // An open context keeps the audio device awake.
    noise.onended = () => { void context.close(); };
    noise.start(context.currentTime + 0.005);
  } catch (error) { console.error("Snapshot could not play its sound.", error); }
}
