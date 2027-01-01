import test from 'node:test';
import assert from 'node:assert';
import { imageRecipes, videoRecipes } from '../recipes.js';

test('every recipe has steps', () => {
  for (const steps of Object.values({ ...imageRecipes, ...videoRecipes })) assert.ok(steps.length);
});
