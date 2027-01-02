import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FOOD_AND_DRINK_DEPARTMENT_IDS,
  isFoodAndDrinkDepartment,
} from './food-and-drink.ts';

test('whitelist contains the two canonical food/drink departments', () => {
  // These are the canonical department ids in
  // src/lib/products/catalogue/departments.ts. The whitelist must
  // include both and no more (owner decision B, sealed 2027-01-02).
  assert.deepEqual(
    [...FOOD_AND_DRINK_DEPARTMENT_IDS].sort(),
    ['food_delivery_restaurants', 'food_grocery_beverages'],
  );
});

test('isFoodAndDrinkDepartment returns true for whitelisted departments', () => {
  assert.equal(isFoodAndDrinkDepartment('food_grocery_beverages'), true);
  assert.equal(isFoodAndDrinkDepartment('food_delivery_restaurants'), true);
});

test('isFoodAndDrinkDepartment returns false for unrelated departments', () => {
  // Pick a random selection of non-food departments from the catalogue.
  assert.equal(isFoodAndDrinkDepartment('electronics_technology'), false);
  assert.equal(isFoodAndDrinkDepartment('clothing_apparel'), false);
  assert.equal(isFoodAndDrinkDepartment('home_garden'), false);
});

test('isFoodAndDrinkDepartment treats null and undefined as non-match', () => {
  assert.equal(isFoodAndDrinkDepartment(null), false);
  assert.equal(isFoodAndDrinkDepartment(undefined), false);
  assert.equal(isFoodAndDrinkDepartment(''), false);
});
