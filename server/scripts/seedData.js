// Sample restaurants + menus for local development. Prices are in PAISE (Rs 1 = 100 paise).
const img = (id, w = 800) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;
const rs = (rupees) => rupees * 100;

module.exports = [
  {
    ownerEmail: 'spiceroute@foodcourt.local',
    restaurant: {
      name: 'Spice Route',
      description: 'Rich, slow-cooked North Indian classics - tandoor specials, creamy gravies and fragrant biryanis.',
      logo: img('photo-1601050690597-df0568f70950', 200),
      coverImage: img('photo-1626777552726-4a6b54c97e46', 1400),
      location: 'Counter 1, Ground Floor',
      cuisineTypes: ['North Indian', 'Mughlai'],
      commissionPercentage: 12,
      openingHours: { open: '09:00', close: '23:00' },
    },
    menu: [
      { category: 'Starters', description: 'Crisp, smoky and shareable', items: [
        { name: 'Punjabi Samosa (2 pcs)', description: 'Flaky pastry stuffed with spiced potato and peas, served with mint and tamarind chutney.', price: rs(60), isVegetarian: true, preparationTime: 8, image: img('photo-1601050690597-df0568f70950') },
        { name: 'Seekh Kebab', description: 'Minced lamb skewers with herbs, grilled over charcoal.', price: rs(260), isVegetarian: false, preparationTime: 20, image: img('photo-1599487488170-d11ec9c172f0') },
      ] },
      { category: 'Main Course - Veg', description: 'Vegetarian gravies', items: [
        { name: 'Paneer Butter Masala', description: 'Soft paneer cubes in a velvety tomato-butter gravy.', price: rs(260), isVegetarian: true, preparationTime: 18, image: img('photo-1631452180519-c014fe946bc7') },
        { name: 'Dal Makhani', description: 'Black lentils simmered overnight with cream and butter.', price: rs(210), isVegetarian: true, preparationTime: 15, image: img('photo-1585937421612-70a008356fbe') },
      ] },
      { category: 'Main Course - Non-Veg', description: 'Chicken from the tandoor and the pot', items: [
        { name: 'Butter Chicken', description: 'Tandoori chicken in a smooth, mildly sweet tomato and butter sauce.', price: rs(320), isVegetarian: false, preparationTime: 20, image: img('photo-1603894584373-5ac82b2ae398') },
        { name: 'Tandoori Chicken (Half)', description: 'Yogurt and spice marinated chicken roasted in the clay oven.', price: rs(340), isVegetarian: false, isAvailable: false, preparationTime: 25, image: img('photo-1617692855027-33b14f061079') },
      ] },
      { category: 'Rice & Biryani', description: 'Slow-cooked, aromatic rice', items: [
        { name: 'Chicken Dum Biryani', description: 'Basmati layered with marinated chicken and sealed to steam in its own juices.', price: rs(300), isVegetarian: false, preparationTime: 25, image: img('photo-1633945274405-b6c8069047b0') },
        { name: 'Veg Biryani', description: 'Seasonal vegetables and saffron rice, served with raita.', price: rs(220), isVegetarian: true, preparationTime: 20, image: img('photo-1645177628172-a94c1f96e6db') },
      ] },
      { category: 'Desserts & Drinks', description: 'Something sweet', items: [
        { name: 'Gulab Jamun (2 pcs)', description: 'Warm milk dumplings soaked in cardamom sugar syrup.', price: rs(90), isVegetarian: true, preparationTime: 5, image: img('photo-1666190092159-3171cf0fbb12') },
        { name: 'Masala Chai', description: 'Strong tea brewed with ginger, cardamom and milk.', price: rs(40), isVegetarian: true, preparationTime: 5, image: img('photo-1544787219-7f47ccb76574') },
      ] },
    ],
  },
  {
    ownerEmail: 'dragonwok@foodcourt.local',
    restaurant: {
      name: 'Dragon Wok',
      description: 'Indo-Chinese street favourites, wok-tossed on high heat - noodles, momos, soups and crispy starters.',
      logo: img('photo-1496116218417-1a781b1c416c', 200),
      coverImage: img('photo-1563245372-f21724e3856d', 1400),
      location: 'Counter 2, Ground Floor',
      cuisineTypes: ['Chinese', 'Indo-Chinese', 'Asian'],
      commissionPercentage: 10,
      openingHours: { open: '11:00', close: '23:30' },
    },
    menu: [
      { category: 'Starters', description: 'Steamed and crispy bites', items: [
        { name: 'Veg Steamed Momos (8 pcs)', description: 'Hand-folded dumplings filled with cabbage, carrot and spring onion, with red chilli chutney.', price: rs(140), isVegetarian: true, preparationTime: 12, image: img('photo-1496116218417-1a781b1c416c') },
        { name: 'Crispy Fried Chicken', description: 'Double-fried chicken pieces tossed in a light garlic-pepper seasoning.', price: rs(220), isVegetarian: false, preparationTime: 15, image: img('photo-1626082927389-6cd097cdc6ec') },
      ] },
      { category: 'Soups', description: 'Hot, comforting bowls', items: [
        { name: 'Sweet Corn Soup', description: 'Silky corn soup with a hint of white pepper.', price: rs(110), isVegetarian: true, preparationTime: 8, image: img('photo-1604152135912-04a022e23696') },
        { name: 'Chicken Manchow Soup', description: 'Spicy, tangy broth with shredded chicken, topped with crispy noodles.', price: rs(140), isVegetarian: false, preparationTime: 10, image: img('photo-1617093727343-374698b1b08d') },
      ] },
      { category: 'Noodles', description: 'Wok-tossed noodles', items: [
        { name: 'Veg Hakka Noodles', description: 'Thin noodles stir-fried with crunchy vegetables and soy.', price: rs(170), isVegetarian: true, preparationTime: 12, image: img('photo-1585032226651-759b368d7246') },
        { name: 'Prawn Ramen Bowl', description: 'Noodles in a light umami broth with prawns and a soft-boiled egg.', price: rs(280), isVegetarian: false, preparationTime: 15, image: img('photo-1569718212165-3a8278d5f624') },
      ] },
      { category: 'Rice & Mains', description: 'Hearty plates', items: [
        { name: 'Veg Fried Rice', description: 'Long-grain rice wok-fried with seasonal vegetables and herbs.', price: rs(170), isVegetarian: true, preparationTime: 12, image: img('photo-1512058564366-18510be2db19') },
        { name: 'Sweet & Sour Chicken', description: 'Crispy chicken with broccoli in a glossy tangy sauce.', price: rs(260), isVegetarian: false, preparationTime: 18, image: img('photo-1525755662778-989d0524087e') },
      ] },
      { category: 'Desserts & Drinks', description: 'Cool down', items: [
        { name: 'Brownie with Ice Cream', description: 'Warm chocolate brownie topped with vanilla ice cream and fudge.', price: rs(150), isVegetarian: true, preparationTime: 6, image: img('photo-1624353365286-3f8d62daad51') },
        { name: 'Iced Lemon Tea', description: 'Black tea over ice with fresh lemon.', price: rs(90), isVegetarian: true, preparationTime: 4, image: img('photo-1556679343-c7306c1976bc') },
      ] },
    ],
  },
  {
    ownerEmail: 'pizzapiazza@foodcourt.local',
    restaurant: {
      name: 'Pizza Piazza',
      description: 'Stone-baked pizzas, fresh pasta and Italian sweets made the classic way.',
      logo: img('photo-1595854341625-f33ee10dbf94', 200),
      coverImage: img('photo-1513104890138-7c749659a591', 1400),
      location: 'Counter 3, First Floor',
      cuisineTypes: ['Italian', 'Pizza', 'Pasta'],
      commissionPercentage: 15,
      openingHours: { open: '10:00', close: '22:00' },
    },
    menu: [
      { category: 'Pizzas', description: 'Thin crust, baked to order', items: [
        { name: 'Margherita', description: 'San Marzano tomato, fresh mozzarella and basil.', price: rs(249), isVegetarian: true, preparationTime: 18, image: img('photo-1574071318508-1cdbab80d002') },
        { name: 'Farmhouse Veg Pizza', description: 'Capsicum, onion, olives and sweet corn on a mozzarella base.', price: rs(329), isVegetarian: true, preparationTime: 20, image: img('photo-1565299624946-b28f40a0ae38') },
        { name: 'Pepperoni Pizza', description: 'Loaded with spicy pepperoni and extra cheese.', price: rs(399), isVegetarian: false, preparationTime: 20, image: img('photo-1541745537411-b8046dc6d66c') },
      ] },
      { category: 'Pasta', description: 'Cooked al dente', items: [
        { name: 'Penne Arrabbiata', description: 'Penne in a spicy garlic and tomato sauce.', price: rs(279), isVegetarian: true, preparationTime: 15, image: img('photo-1621996346565-e3dbc646d9a9') },
        { name: 'Mushroom & Chicken Fettuccine', description: 'Ribbon pasta in a creamy sauce with chicken and mushrooms.', price: rs(329), isVegetarian: false, preparationTime: 18, image: img('photo-1551183053-bf91a1d81141') },
      ] },
      { category: 'Starters & Sides', description: 'To start or share', items: [
        { name: 'Garlic Bread with Cheese', description: 'Toasted loaf with garlic butter and melted mozzarella.', price: rs(149), isVegetarian: true, preparationTime: 8, image: img('photo-1619531040576-f9416740661b') },
        { name: 'Loaded Parmesan Fries', description: 'Skin-on fries tossed in parmesan and herbs.', price: rs(159), isVegetarian: true, preparationTime: 10, image: img('photo-1573080496219-bb080dd4f877') },
      ] },
      { category: 'Salads', description: 'Fresh and light', items: [
        { name: 'Farfalle Pasta Salad', description: 'Bow-tie pasta, cherry tomatoes and pesto dressing.', price: rs(199), isVegetarian: true, preparationTime: 8, image: img('photo-1473093295043-cdd812d0e601') },
      ] },
      { category: 'Desserts & Drinks', description: 'Italian sweet finish', items: [
        { name: 'Tiramisu', description: 'Espresso-soaked sponge layered with mascarpone cream.', price: rs(189), isVegetarian: true, preparationTime: 4, image: img('photo-1571877227200-a0d98ea607e9') },
        { name: 'Fresh Lemonade', description: 'Hand-squeezed lemon, mint and a hint of sugar.', price: rs(99), isVegetarian: true, preparationTime: 4, image: img('photo-1621263764928-df1444c5e859') },
      ] },
    ],
  },
];
