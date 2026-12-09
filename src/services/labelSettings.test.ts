import { afterEach, describe, expect, it, vi } from 'vitest';
import { labelPageHeight, skuFontSize, labelParams, readBuilderLabelSettings, readLabelSettings, readTagPreset, saveTagPreset, supportsLabel, validLabelSize } from './labelSettings';
import { createSeed } from '../data/seed';
afterEach(() => vi.unstubAllGlobals());
describe('label geometry and restore', () => {
  it('defaults to a right tail and remembers either side in presets and print links', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) || null, setItem: (key: string, value: string) => data.set(key, value) });
    const settings = readLabelSettings(new URLSearchParams('template=patel-optics-v1'));
    expect(settings.tailSide).toBe('right');
    for (const tailSide of ['left', 'right'] as const) {
      const changed = { ...settings, tailSide };
      expect(readLabelSettings(labelParams(changed))).toEqual(changed);
      expect(saveTagPreset(changed)).toBe(true);
      expect(readBuilderLabelSettings(new URLSearchParams('template=patel-optics-v1')).tailSide).toBe(tailSide);
    }
    expect(readLabelSettings(new URLSearchParams('template=tag')).tailSide).toBe('left');
    expect(validLabelSize({ ...settings, tailSide: 'wrong' as 'left' })).toBe(false);
    const key = 'patel-optics-demo:tag-printer-preset:patel-v1';
    const old = JSON.parse(data.get(key)!); delete old.tailSide;
    data.set(key, JSON.stringify(old));
    expect(readTagPreset('patel-optics-v1')?.tailSide).toBe('right');
  });
  it('provides the 81 × 12 Patel template with zero alignment and a 3 mm gap', () => {
    const settings = readLabelSettings(new URLSearchParams('template=patel-optics-v1'));
    expect(settings).toMatchObject({ template: 'patel-optics-v1', width: 81, height: 12, printable: 56, offsetX: 0, offsetY: 0, gap: 3, qrSize: 10, guides: false });
    expect(validLabelSize(settings)).toBe(true);
    expect(readLabelSettings(labelParams(settings))).toEqual(settings);
    expect(labelPageHeight(settings)).toBe(12);
    expect(labelPageHeight({ ...settings, feedMode: 'page' })).toBe(15);
    expect(validLabelSize({ ...settings, height: 11 })).toBe(false);
    expect(readLabelSettings(new URLSearchParams('template=patel-optics-v1&qrSize=8'))).toMatchObject({ qrSize: 10 });
    expect(validLabelSize({ ...settings, qrSize: 11 })).toBe(false);
    expect(supportsLabel({ ...createSeed().products[0], sku: 'પટેલ-001' }, settings.template)).toBe(true);
  });
  it('isolates the new template from existing printer calibration', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) || null, setItem: (key: string, value: string) => data.set(key, value) });
    saveTagPreset({ ...readLabelSettings(new URLSearchParams('template=tag')), offsetX: 2, offsetY: -1.5 });
    expect(readBuilderLabelSettings(new URLSearchParams('template=patel-optics-v1'))).toMatchObject({ width: 81, height: 12, offsetX: 0, offsetY: 0 });
    saveTagPreset({ ...readLabelSettings(new URLSearchParams('template=patel-optics-v1')), offsetX: .5, offsetY: .25 });
    expect(readBuilderLabelSettings(new URLSearchParams('template=patel-optics-v1'))).toMatchObject({ offsetX: .5, offsetY: .25 });
    expect(readBuilderLabelSettings(new URLSearchParams('template=patel-optics-v1&offsetX=0&offsetY=0'))).toMatchObject({ offsetX: 0, offsetY: 0 });
    expect(readTagPreset()).toMatchObject({ width: 97, height: 14, offsetX: 2, offsetY: -1.5 });
    const key = 'patel-optics-demo:tag-printer-preset:patel-v1';
    data.set(key, JSON.stringify({ ...JSON.parse(data.get(key)!), qrSize: 8 }));
    expect(readBuilderLabelSettings(new URLSearchParams('template=patel-optics-v1'))).toMatchObject({ qrSize: 10, offsetX: .5, offsetY: .25 });
  });
  it('keeps the original rectangle and provides a separate adjustable tag preset', () => {
    expect(readLabelSettings(new URLSearchParams())).toMatchObject({template:'standard',width:50,height:25,count:1});
    const tag=readLabelSettings(new URLSearchParams('template=tag'));
    expect(tag).toMatchObject({width:97,height:14,printable:50});
    expect(validLabelSize(tag)).toBe(true);
    expect(readLabelSettings(labelParams({...tag,width:80,height:16,printable:55,count:3}))).toMatchObject({width:80,height:16,printable:55,count:3});
    expect(validLabelSize({...tag,printable:90})).toBe(false);
    expect(validLabelSize({...tag,height:10})).toBe(false);
    expect(readLabelSettings(new URLSearchParams('template=tag&width=95&height=13&printable=48'))).toMatchObject({width:95,height:13,printable:48});
    expect(validLabelSize({...tag,width:NaN})).toBe(false);
  });
  it('allows QR text without pretending Code 128 supports non-ASCII SKUs', () => {
    const product={...createSeed().products[0],sku:'પટેલ-001'};
    expect(supportsLabel(product,'tag')).toBe(true);expect(supportsLabel(product,'standard')).toBe(false);
    expect(supportsLabel({...product,sku:'X'.repeat(41)},'tag')).toBe(false);
    expect(supportsLabel({...product,sku:'પ'.repeat(20)},'tag')).toBe(false);
  });
  it('preserves bounded printer alignment without changing physical label dimensions', () => {
    const tag=readLabelSettings(new URLSearchParams('template=tag'));
    expect(tag).toMatchObject({width:97,height:14,offsetX:0,offsetY:-1.5});
    const adjusted={...tag,offsetX:.5,offsetY:1.25};
    expect(readLabelSettings(labelParams(adjusted))).toEqual(adjusted);
    expect(validLabelSize({...tag,offsetY:6})).toBe(false);
    expect(validLabelSize({...tag,offsetX:NaN})).toBe(false);
    expect(readLabelSettings(new URLSearchParams('template=tag&offsetX=Infinity&offsetY=-9'))).toMatchObject({offsetX:0,offsetY:-1.5});
  });
  it('remembers the local printer preset while allowing explicit preview URL settings', () => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => data.get(key) || null, setItem: (key: string, value: string) => data.set(key, value) });
    const settings = {...readLabelSettings(new URLSearchParams('template=tag')), offsetX:.5, offsetY:-1.25, count:9};
    expect(saveTagPreset(settings)).toBe(true);
    expect(readTagPreset()).toMatchObject({width:97,height:14,printable:50,offsetX:.5,offsetY:-1.25});
    expect(readBuilderLabelSettings(new URLSearchParams('template=tag'))).toMatchObject({offsetX:.5,offsetY:-1.25,count:1});
    expect(readBuilderLabelSettings(new URLSearchParams('template=tag&offsetY=-1.5'))).toMatchObject({offsetX:.5,offsetY:-1.5});
    expect(readBuilderLabelSettings(new URLSearchParams())).toMatchObject({template:'patel-optics-v1',width:81,height:12});
    expect(saveTagPreset({...settings,offsetY:9})).toBe(false);
    data.set('patel-optics-demo:tag-printer-preset:v2', '{broken');
    expect(readTagPreset()).toBeUndefined();
  });
  it('keeps label setup usable when browser storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    expect(readTagPreset()).toBeUndefined();
    expect(saveTagPreset(readLabelSettings(new URLSearchParams('template=tag')))).toBe(false);
  });
  it('counts the physical gap exactly once for each feed mode',()=>{
    const settings=readLabelSettings(new URLSearchParams('template=tag'));
    expect(settings).toMatchObject({height:14,width:97,printable:50,gap:3,feedMode:'driver'});
    expect(labelPageHeight(settings)).toBe(14);
    expect(labelPageHeight({...settings,feedMode:'page'})).toBe(17);
    expect(readLabelSettings(labelParams({...settings,feedMode:'page',gap:2.5,qrSize:9.5,guides:true}))).toMatchObject({feedMode:'page',gap:2.5,qrSize:9.5,guides:true});
    expect(validLabelSize({...settings,gap:-1})).toBe(false);
    expect(validLabelSize({...settings,qrSize:12})).toBe(false);
    expect(skuFontSize('W'.repeat(40),22)).toBeLessThan(skuFontSize('PO-26-NO-FR-001',22));
  });
});

it('defaults the builder and old Standard builder URLs to Patel without reusing rectangle dimensions', () => {
  expect(readBuilderLabelSettings(new URLSearchParams())).toMatchObject({ template: 'patel-optics-v1', width: 81, height: 12, qrSize: 10 });
  expect(readBuilderLabelSettings(new URLSearchParams('template=standard&width=50&height=25&count=3'))).toMatchObject({ template: 'patel-optics-v1', width: 81, height: 12, count: 3 });
  expect(readLabelSettings(new URLSearchParams('template=standard'))).toMatchObject({ template: 'standard', width: 50, height: 25 });
});
