// Phase 3 API tests (multi-restaurant cart). Needs the API running (default http://localhost:5000/api) and a seeded DB.
// Usage: npm run test:phase3     (restores everything it changes)
const API = process.env.API_URL || 'http://localhost:5000/api';
const PW = 'Password@123';
let passed = 0;
const failures = [];

async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, body: json };
}
const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: PW } })).body.token;
function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); } else { failures.push(name); console.log(`  FAIL ${name}${extra ? '  -> ' + extra : ''}`); }
}
const is = (name, res, status) => check(name, res.status === status, `expected ${status}, got ${res.status} ${JSON.stringify(res.body)?.slice(0, 200)}`);

async function main() {
  const alice = await login('alice@foodcourt.local');
  const bob = await login('bob@foodcourt.local');
  const admin = await login('admin@foodcourt.local');
  const owner = await login('spiceroute@foodcourt.local');
  const clear = (t) => call('DELETE', '/cart', { token: t });
  await clear(alice); await clear(bob);

  // Pick items by name from the public menus.
  const restaurants = (await call('GET', '/restaurants')).body.restaurants;
  const menus = {};
  for (const r of restaurants) menus[r.name] = { r, items: (await call('GET', `/restaurants/${r._id}`)).body.menu.flatMap((c) => c.items) };
  const A = menus['Spice Route'], B = menus['Dragon Wok'], C = menus['Pizza Piazza'];
  const avail = (m) => m.items.filter((i) => i.isAvailable);
  const [a1, a2] = avail(A), [b1] = avail(B), [c1] = avail(C);
  const unavailable = A.items.find((i) => !i.isAvailable);

  console.log('\n[1] Access control');
  is('anonymous cannot read cart', await call('GET', '/cart'), 401);
  is('anonymous cannot add', await call('POST', '/cart/items', { body: { menuItemId: a1._id } }), 401);
  is('restaurant user cannot use the cart', await call('GET', '/cart', { token: owner }), 403);
  is('admin cannot use the cart', await call('GET', '/cart', { token: admin }), 403);
  let r = await call('GET', '/cart', { token: alice });
  is('customer gets an empty cart', r, 200);
  check('empty cart shape', r.body.cart.groups.length === 0 && r.body.cart.subtotal === 0 && r.body.cart.itemCount === 0);

  console.log('\n[2] Multi-restaurant scenario: 2 items from A, 1 from B, 1 from C');
  is('add A item 1 (qty 2)', r = await call('POST', '/cart/items', { token: alice, body: { menuItemId: a1._id, quantity: 2 } }), 201);
  is('add A item 2', await call('POST', '/cart/items', { token: alice, body: { menuItemId: a2._id } }), 201);
  is('add B item', await call('POST', '/cart/items', { token: alice, body: { menuItemId: b1._id } }), 201);
  is('add C item', r = await call('POST', '/cart/items', { token: alice, body: { menuItemId: c1._id } }), 201);
  r = await call('GET', '/cart', { token: alice });
  let cart = r.body.cart;
  check('one cart holds 3 restaurant groups', cart.groups.length === 3 && cart.restaurantCount === 3);
  check('grouping: A has 2 lines, B 1, C 1', [2, 1, 1].every((n, i) => cart.groups[i].items.length === n));
  const gA = cart.groups.find((g) => g.restaurant.name === 'Spice Route');
  const gB = cart.groups.find((g) => g.restaurant.name === 'Dragon Wok');
  const gC = cart.groups.find((g) => g.restaurant.name === 'Pizza Piazza');
  check('items sit under the right restaurant', gA.items.every((i) => A.items.some((x) => x._id === i.menuItemId)) && gB.items[0].menuItemId === b1._id && gC.items[0].menuItemId === c1._id);
  const subA = a1.price * 2 + a2.price;
  check('subtotal A = 2*a1 + a2', gA.subtotal === subA, `${gA.subtotal} vs ${subA}`);
  check('subtotal B', gB.subtotal === b1.price);
  check('subtotal C', gC.subtotal === c1.price);
  check('combined subtotal is the sum of groups', cart.subtotal === subA + b1.price + c1.price, `${cart.subtotal}`);
  check('item count = units (2+1+1+1)', cart.itemCount === 5);
  check('lines carry live unit price and line total', gA.items.find((i) => i.menuItemId === a1._id).lineTotal === a1.price * 2);

  console.log('\n[3] Quantity changes');
  r = await call('POST', '/cart/items', { token: alice, body: { menuItemId: b1._id, quantity: 2 } });
  check('adding an existing item increases its quantity (no duplicate line)', r.body.cart.groups.find((g) => g.restaurant.name === 'Dragon Wok').items.length === 1 && r.body.cart.groups.find((g) => g.restaurant.name === 'Dragon Wok').items[0].quantity === 3);
  r = await call('PUT', `/cart/items/${b1._id}`, { token: alice, body: { quantity: 4 } });
  is('increase via PUT', r, 200);
  check('quantity now 4, subtotal B = 4x', r.body.cart.groups.find((g) => g.restaurant.name === 'Dragon Wok').subtotal === b1.price * 4);
  r = await call('PUT', `/cart/items/${b1._id}`, { token: alice, body: { quantity: 1 } });
  check('decrease via PUT', r.body.cart.groups.find((g) => g.restaurant.name === 'Dragon Wok').items[0].quantity === 1);
  check('combined subtotal follows', r.body.cart.subtotal === subA + b1.price + c1.price);
  r = await call('DELETE', `/cart/items/${a2._id}`, { token: alice });
  is('remove one item', r, 200);
  check('A now has one line, subtotal 2*a1', r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').items.length === 1 && r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').subtotal === a1.price * 2);

  console.log('\n[4] Persistence (new session = fresh login, nothing held client-side)');
  const alice2 = await login('alice@foodcourt.local');
  r = await call('GET', '/cart', { token: alice2 });
  check('cart is still there after logging in again', r.body.cart.groups.length === 3 && r.body.cart.subtotal === a1.price * 2 + b1.price + c1.price);

  console.log('\n[5] Isolation between customers');
  r = await call('GET', '/cart', { token: bob });
  check("Bob's cart is empty", r.body.cart.groups.length === 0);
  is('Bob cannot touch Alice\'s line (404, his cart has none)', await call('PUT', `/cart/items/${a1._id}`, { token: bob, body: { quantity: 3 } }), 404);

  console.log('\n[6] Validation: quantities');
  for (const [label, q] of [['zero', 0], ['negative', -1], ['fractional', 1.5], ['too many', 21], ['string', '2'], ['null', null]]) {
    is(`add with ${label} quantity rejected`, await call('POST', '/cart/items', { token: alice, body: { menuItemId: a1._id, quantity: q } }), 400);
  }
  is('PUT quantity 0 rejected', await call('PUT', `/cart/items/${a1._id}`, { token: alice, body: { quantity: 0 } }), 400);
  is('PUT negative rejected', await call('PUT', `/cart/items/${a1._id}`, { token: alice, body: { quantity: -5 } }), 400);
  is('PUT missing quantity rejected', await call('PUT', `/cart/items/${a1._id}`, { token: alice, body: {} }), 400);
  is('PUT quantity 21 rejected', await call('PUT', `/cart/items/${a1._id}`, { token: alice, body: { quantity: 21 } }), 400);
  r = await call('POST', '/cart/items', { token: alice, body: { menuItemId: a1._id, quantity: 19 } });
  is('adding past the per-item cap (2+19) rejected', r, 400);
  check('cart unchanged by rejected requests', (await call('GET', '/cart', { token: alice })).body.cart.subtotal === a1.price * 2 + b1.price + c1.price);

  console.log('\n[7] Validation: items and ownership');
  is('missing menuItemId', await call('POST', '/cart/items', { token: alice, body: {} }), 400);
  is('malformed menuItemId', await call('POST', '/cart/items', { token: alice, body: { menuItemId: 'nope' } }), 400);
  is('object menuItemId (operator injection)', await call('POST', '/cart/items', { token: alice, body: { menuItemId: { $ne: null } } }), 400);
  is('unknown menu item', await call('POST', '/cart/items', { token: alice, body: { menuItemId: '64b000000000000000000000' } }), 404);
  is('wrong restaurantId for the item', await call('POST', '/cart/items', { token: alice, body: { menuItemId: a1._id, restaurantId: B.r._id } }), 400);
  is('correct restaurantId accepted', await call('POST', '/cart/items', { token: alice, body: { menuItemId: a1._id, restaurantId: A.r._id } }), 201);
  await call('PUT', `/cart/items/${a1._id}`, { token: alice, body: { quantity: 2 } });
  is('PUT bad id in URL', await call('PUT', '/cart/items/not-an-id', { token: alice, body: { quantity: 1 } }), 400);
  is('PUT item not in cart', await call('PUT', `/cart/items/${a2._id}`, { token: alice, body: { quantity: 1 } }), 404);
  is('DELETE item not in cart', await call('DELETE', `/cart/items/${a2._id}`, { token: alice }), 404);
  is('DELETE restaurant not in cart', await call('DELETE', `/cart/restaurant/${C.r._id}x`, { token: alice }), 400);
  is('client-supplied price is ignored', r = await call('POST', '/cart/items', { token: alice, body: { menuItemId: a2._id, quantity: 1, price: 1, priceSnapshot: 1, unitPrice: 1 } }), 201);
  check('server price used', r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').items.find((i) => i.menuItemId === a2._id).unitPrice === a2.price);
  is('unavailable item cannot be added', await call('POST', '/cart/items', { token: alice, body: { menuItemId: unavailable._id } }), 409);

  console.log('\n[8] Live prices and availability (owner changes the menu while it is in the cart)');
  const oldPrice = a2.price;
  is('owner changes price', await call('PUT', `/my-restaurant/items/${a2._id}`, { token: owner, body: { price: oldPrice + 5000 } }), 200);
  r = await call('GET', '/cart', { token: alice });
  let line = r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').items.find((i) => i.menuItemId === a2._id);
  check('cart shows the new MongoDB price, flagged as changed', line.unitPrice === oldPrice + 5000 && line.priceChanged && line.previousPrice === oldPrice, JSON.stringify(line));
  check('subtotal uses the new price', r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').subtotal === a1.price * 2 + oldPrice + 5000);
  is('owner marks the item unavailable', await call('PATCH', `/my-restaurant/items/${a2._id}/availability`, { token: owner, body: { isAvailable: false } }), 200);
  r = await call('GET', '/cart', { token: alice });
  line = r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').items.find((i) => i.menuItemId === a2._id);
  check('line flagged unavailable and excluded from totals', !line.available && line.lineTotal === 0 && r.body.cart.hasIssues && r.body.cart.groups.find((g) => g.restaurant.name === 'Spice Route').subtotal === a1.price * 2);
  is('cannot increase an unavailable line', await call('PUT', `/cart/items/${a2._id}`, { token: alice, body: { quantity: 2 } }), 409);
  is('stale line can still be removed', await call('DELETE', `/cart/items/${a2._id}`, { token: alice }), 200);
  await call('PATCH', `/my-restaurant/items/${a2._id}/availability`, { token: owner, body: { isAvailable: true } });
  is('restore price', await call('PUT', `/my-restaurant/items/${a2._id}`, { token: owner, body: { price: oldPrice } }), 200);

  console.log('\n[9] Inactive restaurant');
  is('admin deactivates Pizza Piazza', await call('PATCH', `/admin/restaurants/${C.r._id}/status`, { token: admin, body: { isActive: false } }), 200);
  try {
    is('cannot add from an inactive restaurant', await call('POST', '/cart/items', { token: alice, body: { menuItemId: avail(C)[1]._id } }), 409);
    r = await call('GET', '/cart', { token: alice });
    const g = r.body.cart.groups.find((x) => x.restaurant.name === 'Pizza Piazza');
    check('existing C line flagged and excluded from the total', g && !g.items[0].available && g.subtotal === 0 && r.body.cart.hasIssues);
    is('cannot increase quantity there', await call('PUT', `/cart/items/${c1._id}`, { token: alice, body: { quantity: 2 } }), 409);
  } finally {
    is('admin reactivates Pizza Piazza', await call('PATCH', `/admin/restaurants/${C.r._id}/status`, { token: admin, body: { isActive: true } }), 200);
  }

  console.log('\n[10] Remove a restaurant / clear');
  r = await call('DELETE', `/cart/restaurant/${B.r._id}`, { token: alice });
  is('remove all Dragon Wok items', r, 200);
  check('B group gone, A and C remain', r.body.cart.groups.length === 2 && !r.body.cart.groups.some((g) => g.restaurant.name === 'Dragon Wok'));
  is('removing it again -> 404', await call('DELETE', `/cart/restaurant/${B.r._id}`, { token: alice }), 404);
  is('bad restaurant id -> 400', await call('DELETE', '/cart/restaurant/zzz', { token: alice }), 400);
  r = await call('DELETE', '/cart', { token: alice });
  is('clear cart', r, 200);
  check('cart is empty', r.body.cart.groups.length === 0 && r.body.cart.subtotal === 0);
  is('clearing an empty cart is fine', await call('DELETE', '/cart', { token: alice }), 200);

  console.log('\n[11] Concurrency');
  const burst = await Promise.all(Array.from({ length: 6 }, () => call('POST', '/cart/items', { token: bob, body: { menuItemId: a1._id } })));
  r = await call('GET', '/cart', { token: bob });
  const bl = r.body.cart.groups.flatMap((g) => g.items);
  check('6 parallel adds never create duplicate lines', bl.length === 1, JSON.stringify(bl.map((x) => x.quantity)));
  check('every successful add was counted exactly once', bl[0].quantity === burst.filter((x) => x.status === 201).length, `qty ${bl[0].quantity}, ok ${burst.filter((x) => x.status === 201).length}`);

  console.log('\n[12] Phase 2 validate endpoint still works');
  is('POST /cart/validate', r = await call('POST', '/cart/validate', { token: bob, body: { items: [{ menuItemId: a1._id, quantity: 2 }] } }), 200);

  await clear(alice); await clear(bob);
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
}
main().catch((e) => { console.error(e); process.exit(1); });
