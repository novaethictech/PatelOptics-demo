import {describe,it,expect} from 'vitest';
import {acceptsNumericText,numericEntryError,numericEntryOptions} from './numericEntry';
describe('normal numeric text entry',()=>{
  it('rejects letters, exponent notation, negative unsigned values and decimal quantities',()=>{
    expect(acceptsNumericText('123',false,false)).toBe(true);
    for(const value of ['1e3','12abc','-2','2.5','1 000'])expect(acceptsNumericText(value,false,false)).toBe(false);
    expect(numericEntryOptions(0,1)).toEqual({signed:false,decimal:false});
  });
  it('allows editable decimal money and signed prescription/stock values',()=>{
    for(const value of ['', '.', '0.', '125.50'])expect(acceptsNumericText(value,false,true)).toBe(true);
    for(const value of ['-', '-2.25', '+1.5'])expect(acceptsNumericText(value,true,true)).toBe(true);
    expect(numericEntryError('-',-5,5,'.25')).toBeTruthy();
    expect(numericEntryError('.')).toBeTruthy();
    expect(numericEntryError('0',0,100,'.01')).toBe('');
    expect(numericEntryError('101',0,100,'.01')).toBeTruthy();
    expect(numericEntryError('1.5',0,100,1)).toBeTruthy();
    expect(numericEntryError('-1.25',-5,5,'.25')).toBe('');
  });
});
