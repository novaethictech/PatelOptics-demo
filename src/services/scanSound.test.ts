import {afterEach,describe,expect,it,vi} from 'vitest';
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
describe('scan success sound',()=>{
  it('does not create audio when switched off',async()=>{
    const create=vi.fn();vi.stubGlobal('AudioContext',create);
    const {playScanBeep}=await import('./scanSound');
    expect(await playScanBeep(false)).toBe(false);expect(create).not.toHaveBeenCalled();
  });
  it('plays one short beep and reuses the context',async()=>{
    const start=vi.fn(),stop=vi.fn(),connect=vi.fn(),disconnect=vi.fn();
    const oscillator={frequency:{setValueAtTime:vi.fn()},connect,disconnect,start,stop};
    const gain={gain:{setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn()},connect,disconnect};
    const ctor=vi.fn(function(){return {state:'running',currentTime:1,destination:{},createOscillator:()=>({...oscillator}),createGain:()=>gain};});
    vi.stubGlobal('AudioContext',ctor);
    const {playScanBeep}=await import('./scanSound');
    expect(await playScanBeep()).toBe(true);expect(await playScanBeep()).toBe(true);
    expect(ctor).toHaveBeenCalledTimes(1);expect(start).toHaveBeenCalledTimes(2);expect(stop).toHaveBeenCalledWith(1.1);
  });
  it('does not propagate unavailable audio into billing',async()=>{
    vi.stubGlobal('AudioContext',vi.fn(function(){throw new Error('unavailable');}));
    const {playScanBeep}=await import('./scanSound');expect(await playScanBeep()).toBe(false);
  });
});
