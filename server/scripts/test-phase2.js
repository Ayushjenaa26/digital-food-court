// Phase 2 API tests. Needs the API running on API_URL (default http://localhost:5000/api) and a seeded DB.
// Usage: npm run test:phase2     (creates temporary data and removes it afterwards)
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const env = require('../config/env');

const API = process.env.API_URL || 'http://localhost:5000/api';
const PW = 'Password@123';
let passed = 0;
const failures = [];

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, body: json };
}
const login = async (email, password = PW) => (await call('POST', '/auth/login', { body: { email, password } })).body.token;

function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failures.push(name); console.log(`  FAIL ${name}${extra ? '  -> ' + extra : ''}`); }
}
const is = (name, res, status) => check(name, res.status === status, `expected ${status}, got ${res.status} ${JSON.stringify(res.body)?.slice(0, 160)}`);

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
const uploadForm = (buf, filename, type) => { const f = new FormData(); f.append('image', new Blob([buf], { type }), filename); return f; };

async function main() {
  console.log('\n[1] Public browsing');
  let r = await call('GET', '/restaurants');
  is('list restaurants (public, no login)', r, 200);
  const list = r.body.restaurants || [];
  check('at least 3 restaurants', list.length >= 3);
  check('commission and owner hidden from public', list.every((x) => x.commissionPercentage === undefined && x.ownerId === undefined));
  check('every card has a status', list.every((x) => ['OPEN', 'CLOSED'].includes(x.status)));
  r = await call('GET', '/restaurants?search=dragon');
  check('search by name', r.body.restaurants.length === 1 && r.body.restaurants[0].name === 'Dragon Wok');
  r = await call('GET', '/restaurants?cuisine=italian');
  check('filter by cuisine (case-insensitive)', r.body.restaurants.length === 1 && r.body.restaurants[0].name === 'Pizza Piazza');
  r = await call('GET', '/restaurants?vegetarian=true');
  check('vegetarian filter keeps restaurants with veg items', r.body.restaurants.length >= 3);
  r = await call('GET', '/restaurants?search[$ne]=x');
  is('query-operator injection is refused (400), never a 500', r, 400);
  r = await call('GET', '/restaurants/cuisines');
  check('cuisine list', r.body.cuisines.includes('Chinese') && r.body.cuisines.includes('Italian'));
  const spice = list.find((x) => x.name === 'Spice Route');
  r = await call('GET', `/restaurants/${spice._id}`);
  is('restaurant detail', r, 200);
  check('5 categories, 10 items in menu', r.body.menu.length === 5 && r.body.menu.flatMap((c) => c.items).length === 10);
  check('item prices are integer paise', r.body.menu.flatMap((c) => c.items).every((i) => Number.isInteger(i.price) && i.price >= 100));
  r = await call('GET', `/restaurants/${spice._id}?vegetarian=true`);
  check('vegetarian menu filter', r.body.menu.flatMap((c) => c.items).every((i) => i.isVegetarian) && r.body.menu.length > 0);
  is('bad id -> 400', await call('GET', '/restaurants/not-an-id'), 400);
  is('unknown id -> 404', await call('GET', '/restaurants/64b000000000000000000000'), 404);

  console.log('\n[2] Role permissions');
  const [adminT, custT, spiceT, wokT] = await Promise.all([login('admin@foodcourt.local'), login('alice@foodcourt.local'), login('spiceroute@foodcourt.local'), login('dragonwok@foodcourt.local')]);
  is('my-restaurant needs login', await call('GET', '/my-restaurant'), 401);
  is('customer cannot use restaurant dashboard', await call('GET', '/my-restaurant', { token: custT }), 403);
  is('admin cannot use restaurant dashboard', await call('GET', '/my-restaurant', { token: adminT }), 403);
  is('admin API needs login', await call('GET', '/admin/restaurants'), 401);
  is('customer cannot use admin API', await call('GET', '/admin/restaurants', { token: custT }), 403);
  is('restaurant cannot use admin API', await call('GET', '/admin/restaurants', { token: spiceT }), 403);
  is('restaurant cannot create restaurants', await call('POST', '/admin/restaurants', { token: spiceT, body: { name: 'Sneaky' } }), 403);

  console.log('\n[3] Restaurant dashboard (Spice Route)');
  r = await call('GET', '/my-restaurant', { token: spiceT });
  is('own profile', r, 200);
  check('profile is Spice Route', r.body.restaurant.name === 'Spice Route');
  r = await call('GET', '/my-restaurant/stats', { token: spiceT });
  is('stats', r, 200);
  check('stats totals', r.body.stats.totalItems === 10 && r.body.stats.totalCategories === 5 && r.body.stats.unavailableItems >= 1);

  r = await call('PUT', '/my-restaurant', { token: spiceT, body: { description: 'Updated by test', commissionPercentage: 0, isActive: false, ownerId: '64b000000000000000000000' } });
  is('update own profile', r, 200);
  check('description updated', r.body.restaurant.description === 'Updated by test');
  check('commission / isActive / ownerId NOT changeable by restaurant', r.body.restaurant.commissionPercentage === 12 && r.body.restaurant.isActive === true && r.body.restaurant.ownerId !== '64b000000000000000000000');
  is('bad opening hours rejected', await call('PUT', '/my-restaurant', { token: spiceT, body: { openingHours: { open: '25:00', close: '10:00' } } }), 400);
  is('bad logo URL rejected', await call('PUT', '/my-restaurant', { token: spiceT, body: { logo: 'javascript:alert(1)' } }), 400);
  await call('PUT', '/my-restaurant', { token: spiceT, body: { description: 'Rich, slow-cooked North Indian classics - tandoor specials, creamy gravies and fragrant biryanis.' } });

  // categories
  r = await call('POST', '/my-restaurant/categories', { token: spiceT, body: { name: 'Test Specials', description: 'tmp' } });
  is('create category', r, 201);
  const cat = r.body.category;
  is('duplicate category name -> 409', await call('POST', '/my-restaurant/categories', { token: spiceT, body: { name: 'Test Specials' } }), 409);
  is('blank category name -> 400', await call('POST', '/my-restaurant/categories', { token: spiceT, body: { name: ' ' } }), 400);
  r = await call('PUT', `/my-restaurant/categories/${cat._id}`, { token: spiceT, body: { name: 'Test Specials 2' } });
  check('edit category', r.status === 200 && r.body.category.name === 'Test Specials 2');

  // items
  r = await call('POST', '/my-restaurant/items', { token: spiceT, body: { categoryId: cat._id, name: 'Test Dish', description: 'x', price: 15050, isVegetarian: true, preparationTime: 9, image: '' } });
  is('create item', r, 201);
  const item = r.body.item;
  check('item belongs to my restaurant', item.restaurantId === spice._id);
  is('decimal price rejected', await call('POST', '/my-restaurant/items', { token: spiceT, body: { categoryId: cat._id, name: 'Bad Price', price: 150.5 } }), 400);
  is('zero price rejected', await call('POST', '/my-restaurant/items', { token: spiceT, body: { categoryId: cat._id, name: 'Free', price: 0 } }), 400);
  is('missing category rejected', await call('POST', '/my-restaurant/items', { token: spiceT, body: { name: 'No Cat', price: 100 } }), 400);
  is('duplicate item name -> 409', await call('POST', '/my-restaurant/items', { token: spiceT, body: { categoryId: cat._id, name: 'Test Dish', price: 100 } }), 409);
  r = await call('PUT', `/my-restaurant/items/${item._id}`, { token: spiceT, body: { price: 17500, name: 'Test Dish Renamed', restaurantId: '64b000000000000000000000' } });
  check('edit item (restaurantId in body ignored)', r.status === 200 && r.body.item.price === 17500 && r.body.item.restaurantId === spice._id);

  // cross-restaurant protection: Dragon Wok's data
  const wokMenu = (await call('GET', '/my-restaurant/menu', { token: wokT })).body.menu;
  const wokCat = wokMenu[0];
  const wokItem = wokCat.items[0];
  is('cannot edit another restaurant\'s category', await call('PUT', `/my-restaurant/categories/${wokCat._id}`, { token: spiceT, body: { name: 'Hacked' } }), 404);
  is('cannot delete another restaurant\'s category', await call('DELETE', `/my-restaurant/categories/${wokCat._id}`, { token: spiceT }), 404);
  is('cannot edit another restaurant\'s item', await call('PUT', `/my-restaurant/items/${wokItem._id}`, { token: spiceT, body: { price: 1 } }), 404);
  is('cannot toggle another restaurant\'s item', await call('PATCH', `/my-restaurant/items/${wokItem._id}/availability`, { token: spiceT, body: { isAvailable: false } }), 404);
  is('cannot delete another restaurant\'s item', await call('DELETE', `/my-restaurant/items/${wokItem._id}`, { token: spiceT }), 404);
  is('cannot put my item in another restaurant\'s category', await call('PUT', `/my-restaurant/items/${item._id}`, { token: spiceT, body: { categoryId: wokCat._id } }), 400);
  is('cannot create item in another restaurant\'s category', await call('POST', '/my-restaurant/items', { token: spiceT, body: { categoryId: wokCat._id, name: 'Intruder', price: 100 } }), 400);
  check('other restaurant\'s item untouched', (await call('GET', '/my-restaurant/menu', { token: wokT })).body.menu[0].items[0].price === wokItem.price);

  // availability + delete rules
  r = await call('PATCH', `/my-restaurant/items/${item._id}/availability`, { token: spiceT, body: { isAvailable: false } });
  check('mark unavailable', r.status === 200 && r.body.item.isAvailable === false);
  is('non-boolean availability rejected', await call('PATCH', `/my-restaurant/items/${item._id}/availability`, { token: spiceT, body: { isAvailable: 'no' } }), 400);
  is('category with items cannot be deleted', await call('DELETE', `/my-restaurant/categories/${cat._id}`, { token: spiceT }), 409);

  console.log('\n[4] Cart / checkout rules');
  const spiceMenu = (await call('GET', `/restaurants/${spice._id}`)).body.menu.flatMap((c) => c.items);
  const unavailableSeeded = spiceMenu.find((i) => !i.isAvailable);
  const okItem = spiceMenu.find((i) => i.isAvailable);
  check('seed contains an unavailable item', !!unavailableSeeded);
  r = await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: okItem._id, quantity: 2 }] } });
  check('available item validates with server price', r.status === 200 && r.body.total === okItem.price * 2);
  r = await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: okItem._id, quantity: 1 }, { menuItemId: unavailableSeeded._id, quantity: 1 }] } });
  check('unavailable item cannot be checked out', r.status === 409 && r.body.errors.some((e) => /unavailable/.test(e.reason)));
  r = await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: item._id, quantity: 1 }] } });
  check('item I just marked unavailable is rejected', r.status === 409);
  is('bad quantity rejected', await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: okItem._id, quantity: 0 }] } }), 400);
  is('restaurant users cannot checkout', await call('POST', '/cart/validate', { token: spiceT, body: { items: [{ menuItemId: okItem._id, quantity: 1 }] } }), 403);

  // clean up temp item/category through the API
  is('delete item', await call('DELETE', `/my-restaurant/items/${item._id}`, { token: spiceT }), 200);
  is('delete empty category', await call('DELETE', `/my-restaurant/categories/${cat._id}`, { token: spiceT }), 200);

  console.log('\n[5] Image upload');
  r = await call('POST', '/uploads', { token: spiceT, form: uploadForm(PNG, 'dish.png', 'image/png') });
  is('restaurant uploads a PNG', r, 201);
  const imgRes = await fetch(API.replace(/\/api$/, '') + r.body.url);
  check('uploaded image is served', imgRes.status === 200 && imgRes.headers.get('content-type') === 'image/png');
  fs.unlinkSync(path.join(__dirname, '..', r.body.url)); // remove the test upload
  is('text file renamed to .png rejected (signature check)', await call('POST', '/uploads', { token: spiceT, form: uploadForm(Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png') }), 400);
  is('non-image type rejected', await call('POST', '/uploads', { token: spiceT, form: uploadForm(Buffer.from('hello'), 'x.txt', 'text/plain') }), 400);
  is('oversized image rejected', await call('POST', '/uploads', { token: spiceT, form: uploadForm(Buffer.concat([PNG, Buffer.alloc(2.5 * 1024 * 1024)]), 'big.png', 'image/png') }), 400);
  is('customer cannot upload', await call('POST', '/uploads', { token: custT, form: uploadForm(PNG, 'a.png', 'image/png') }), 403);
  is('anonymous cannot upload', await call('POST', '/uploads', { form: uploadForm(PNG, 'a.png', 'image/png') }), 401);

  console.log('\n[6] Admin restaurant management');
  const stamp = Date.now();
  const ownerEmail = `owner${stamp}@test.local`;
  r = await call('POST', '/admin/restaurants', { token: adminT, body: { name: `Test Kitchen ${stamp}`, description: 'temp', cuisineTypes: ['Test', ' Fusion ', ''], location: 'Counter 9', commissionPercentage: 7.5, openingHours: { open: '00:00', close: '00:00' }, owner: { name: 'Test Owner', email: ownerEmail, phone: '9999999999', password: 'Password@123' } } });
  is('admin creates restaurant + owner', r, 201);
  const created = r.body.restaurant;
  check('cuisines cleaned, commission saved, owner linked', created.cuisineTypes.join() === 'Test,Fusion' && created.commissionPercentage === 7.5 && created.owners.length === 1 && created.ownerId === String(created.owners[0]._id));
  check('24h hours => open now', created.status === 'OPEN');
  is('duplicate restaurant name -> 409', await call('POST', '/admin/restaurants', { token: adminT, body: { name: created.name } }), 409);
  is('invalid commission -> 400', await call('POST', '/admin/restaurants', { token: adminT, body: { name: 'Bad Commission', commissionPercentage: 150 } }), 400);
  is('duplicate owner email -> 400', await call('POST', '/admin/restaurants', { token: adminT, body: { name: `Dup Owner ${stamp}`, owner: { name: 'X Y', email: ownerEmail, phone: '9999999999', password: 'Password@123' } } }), 400);
  check('failed create leaves no orphan restaurant', !(await call('GET', '/admin/restaurants', { token: adminT })).body.restaurants.some((x) => x.name === `Dup Owner ${stamp}`));
  const newOwnerT = await login(ownerEmail);
  check('new owner can log in and sees own restaurant', (await call('GET', '/my-restaurant', { token: newOwnerT })).body.restaurant.name === created.name);

  r = await call('PUT', `/admin/restaurants/${created._id}`, { token: adminT, body: { location: 'Counter 10', commissionPercentage: 20 } });
  check('admin edits info', r.status === 200 && r.body.restaurant.location === 'Counter 10' && r.body.restaurant.commissionPercentage === 20);
  r = await call('PATCH', `/admin/restaurants/${created._id}/commission`, { token: adminT, body: { commissionPercentage: 12.5 } });
  check('admin sets commission', r.status === 200 && r.body.restaurant.commissionPercentage === 12.5);
  is('commission out of range -> 400', await call('PATCH', `/admin/restaurants/${created._id}/commission`, { token: adminT, body: { commissionPercentage: -1 } }), 400);
  check('admin list includes inactive & active', (await call('GET', '/admin/restaurants', { token: adminT })).body.count >= 4);

  // give it a menu item so we can test the inactive-restaurant rule
  const nc = (await call('POST', '/my-restaurant/categories', { token: newOwnerT, body: { name: 'Mains' } })).body.category;
  const ni = (await call('POST', '/my-restaurant/items', { token: newOwnerT, body: { categoryId: nc._id, name: 'Test Plate', price: 9900 } })).body.item;
  check('new restaurant is publicly visible', (await call('GET', `/restaurants/${created._id}`)).status === 200);
  check('item checks out while active', (await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: ni._id, quantity: 1 }] } })).status === 200);

  r = await call('PATCH', `/admin/restaurants/${created._id}/status`, { token: adminT, body: { isActive: false } });
  check('admin deactivates', r.status === 200 && r.body.restaurant.isActive === false && r.body.restaurant.status === 'INACTIVE');
  check('inactive hidden from public list', !(await call('GET', '/restaurants')).body.restaurants.some((x) => x._id === created._id));
  is('inactive detail -> 404 for customers', await call('GET', `/restaurants/${created._id}`), 404);
  r = await call('POST', '/cart/validate', { token: custT, body: { items: [{ menuItemId: ni._id, quantity: 1 }] } });
  check('inactive restaurant cannot take orders', r.status === 409 && /not accepting orders/.test(r.body.errors[0].reason));
  is('non-boolean status rejected', await call('PATCH', `/admin/restaurants/${created._id}/status`, { token: adminT, body: { isActive: 'false' } }), 400);
  is('re-activate', await call('PATCH', `/admin/restaurants/${created._id}/status`, { token: adminT, body: { isActive: true } }), 200);
  is('cannot hard-delete restaurant that has owner accounts', await call('DELETE', `/admin/restaurants/${created._id}`, { token: adminT }), 409);
  r = await call('POST', '/admin/restaurants', { token: adminT, body: { name: `Ownerless ${stamp}` } });
  is('create without owner', r, 201);
  is('delete ownerless restaurant', await call('DELETE', `/admin/restaurants/${r.body.restaurant._id}`, { token: adminT }), 200);

  console.log('\n[7] Opening status');
  const sample = (await call('PUT', '/my-restaurant', { token: wokT, body: { isOpen: false } }));
  check('manual close => CLOSED', sample.body.restaurant.status === 'CLOSED' && /Closed by/.test(sample.body.restaurant.statusReason));
  check('open=true filter excludes closed', !(await call('GET', '/restaurants?open=true')).body.restaurants.some((x) => x.name === 'Dragon Wok'));
  await call('PUT', '/my-restaurant', { token: wokT, body: { isOpen: true } });

  // cleanup: remove the temp owner + restaurant (+ menu)
  await mongoose.connect(env.mongoUri);
  await mongoose.connection.collection('users').deleteOne({ email: ownerEmail });
  await mongoose.connection.collection('menuitems').deleteMany({ restaurantId: new mongoose.Types.ObjectId(created._id) });
  await mongoose.connection.collection('menucategories').deleteMany({ restaurantId: new mongoose.Types.ObjectId(created._id) });
  await mongoose.connection.collection('restaurants').deleteOne({ _id: new mongoose.Types.ObjectId(created._id) });
  await mongoose.disconnect();
}

main()
  .catch((e) => { failures.push('crashed: ' + e.message); console.error(e); })
  .finally(() => {
    console.log(`\n${passed} passed, ${failures.length} failed`);
    if (failures.length) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
  });
