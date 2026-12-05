import { CHEMICAL_ELEMENTS } from './chemical-elements.data';

describe('chemical elements', () => {
  it('contains all 118 elements in atomic-number order with unique names and symbols', () => {
    expect(CHEMICAL_ELEMENTS.map((element) => element.atomicNumber)).toEqual(
      Array.from({ length: 118 }, (_, index) => index + 1),
    );
    expect(new Set(CHEMICAL_ELEMENTS.map((element) => element.symbol)).size).toBe(118);
    expect(new Set(CHEMICAL_ELEMENTS.map((element) => element.name)).size).toBe(118);
  });
});
