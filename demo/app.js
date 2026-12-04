const products = [
  {id:1,name:'Pikachu — 151',category:'Card singles',game:'Pokémon',set:'Scarlet & Violet 151',price:18.99,quantity:3,status:'In stock',art:'art-pokemon',tag:'PIKACHU'},
  {id:2,name:'One Piece OP-05 Booster Box',category:'Sealed cards',game:'One Piece TCG',set:'Awakening of the New Era',price:109.99,quantity:2,status:'Low stock',art:'art-onepiece',tag:'OP-05'},
  {id:3,name:'Chrono Trigger',category:'Video games',game:'SNES',set:'Authentic cartridge',price:249.99,quantity:1,status:'Low stock',art:'art-game',tag:'SNES'},
  {id:4,name:'Magic: Lightning Bolt',category:'Card singles',game:'Magic: The Gathering',set:'Strixhaven Mystical Archive',price:7.5,quantity:8,status:'In stock',art:'art-pokemon',tag:'MAGIC'},
  {id:5,name:'Gundam RX-78 Figure',category:'Anime figures',game:'Mobile Suit Gundam',set:'Entry Grade',price:34.99,quantity:4,status:'In stock',art:'art-toy',tag:'GUNDAM'},
  {id:6,name:'Sonic the Hedgehog Plush',category:'Toys',game:'Sonic',set:'Classic 10-inch',price:24.99,quantity:5,status:'In stock',art:'art-game',tag:'SONIC'},
  {id:7,name:'Pokémon Scarlet & Violet ETB',category:'Sealed cards',game:'Pokémon',set:'Stellar Crown',price:44.99,quantity:2,status:'Low stock',art:'art-pokemon',tag:'ETB'},
  {id:8,name:'Luffy — OP01-001',category:'Card singles',game:'One Piece TCG',set:'Romance Dawn',price:29.99,quantity:6,status:'In stock',art:'art-onepiece',tag:'LUFFY'}
];
let inventory = [...products];
const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#039;','"':'&quot;'}[char]));
function render(){
  const query = $('#search').value.trim().toLowerCase(); const category = $('#category').value; const status = $('#status').value;
  const visible = inventory.filter((item) => { const text = `${item.name} ${item.game} ${item.set}`.toLowerCase(); return text.includes(query) && (category==='all'||item.category===category) && (status==='all'||item.status===status); });
  $('#result-count').textContent = `${visible.length} sample item${visible.length===1?'':'s'}`;
  $('#product-grid').innerHTML = visible.length ? visible.map((item) => `<article class="product" data-product="${item.id}"><div class="product-art ${item.art}"><strong>${escapeHtml(item.tag)}</strong></div><div class="product-info"><h3>${escapeHtml(item.name)}</h3><div class="meta"><span>${escapeHtml(item.game)}</span><span>${item.status}</span></div><div class="price">$${item.price.toFixed(2)}</div></div></article>`).join('') : '<p class="muted">No sample items match those filters.</p>';
  document.querySelectorAll('[data-product]').forEach((card) => card.addEventListener('click', () => openProduct(Number(card.dataset.product))));
}
function openProduct(id){ const item = inventory.find((entry) => entry.id===id); if(!item) return; $('#modal-content').innerHTML = `<div class="modal-product-art ${item.art}"><strong>${escapeHtml(item.tag)}</strong></div><p class="eyebrow">${escapeHtml(item.category)} · ${escapeHtml(item.status)}</p><h2>${escapeHtml(item.name)}</h2><p class="muted">${escapeHtml(item.game)} · ${escapeHtml(item.set)}</p><div class="meta"><span>${item.quantity} on hand</span><span>Demo price</span></div><p class="price" style="font-size:24px">$${item.price.toFixed(2)}</p><p class="muted">This product detail is part of the static GitHub Pages demo. The production app connects this view to authenticated inventory and database services.</p>`; $('#product-modal').hidden=false; }
function closeModal(id){ $(id).hidden=true; }
$('#search').addEventListener('input', render); $('#category').addEventListener('change', render); $('#status').addEventListener('change', render);
document.querySelectorAll('[data-close-modal]').forEach((element) => element.addEventListener('click', () => closeModal('#product-modal')));
document.querySelectorAll('[data-open-staff]').forEach((element) => element.addEventListener('click', () => { $('#staff-modal').hidden=false; }));
document.querySelectorAll('[data-close-staff]').forEach((element) => element.addEventListener('click', () => closeModal('#staff-modal')));
$('#add-form').addEventListener('submit', (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); const item = {id:Date.now(),name:data.get('name'),category:data.get('category'),game:'Demo intake',set:'Added in browser only',price:Number(data.get('price')),quantity:Number(data.get('quantity')),status:Number(data.get('quantity'))<2?'Low stock':'In stock',art:'art-toy',tag:'NEW'}; inventory.unshift(item); event.currentTarget.reset(); $('#staff-message').textContent='Sample item added in this browser session. It is not saved to a real inventory.'; $('#staff-message').hidden=false; render(); });
render();
