import {submitOrder} from './checkout.js';
'use strict';
const $=s=>document.querySelector(s);
const cardsRestaurants=$('.cards-restaurants'),cardsMenu=$('.cards-menu');
let partners=[],login=localStorage.getItem('deliveryFoodLogin')||'',requestId=0;
let cart=[];
const inputSearch=$('#search');
let searchTimer;
async function getData(url){const response=await fetch(url);if(!response.ok)throw new Error('Помилка завантаження '+url+': '+response.status);return await response.json();}
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function info({stars,price,kitchen}){return '<span class="rating">★ '+escape(stars)+'</span><span>від '+escape(price)+' ₴</span><span>'+escape(kitchen)+'</span>';}
function createCardRestaurant({image,kitchen,name,price,products,stars,time_of_delivery}){
const card=document.createElement('a');card.className='card card-restaurant';card.href='#menu';card.dataset.products=products;
card.innerHTML='<img class="card-image" src="'+escape(image)+'" alt="'+escape(name)+'"><div class="card-text"><div class="card-heading"><h3 class="card-title">'+escape(name)+'</h3><span class="card-tag">'+escape(time_of_delivery)+' хвилин</span></div><div class="card-info">'+info({stars,price,kitchen})+'</div></div>';cardsRestaurants.append(card);}
function createCardGood({description,id,image,name,price,restaurantName}){
const card=document.createElement('div');card.className='card';card.dataset.id=String(id);
card.innerHTML='<img class="card-image" src="'+escape(image)+'" alt="'+escape(name)+'"><div class="card-text"><h3 class="card-title">'+escape(name)+'</h3>'+(restaurantName?'<p class="card-restaurant-name">'+escape(restaurantName)+'</p>':'')+'<p class="ingredients">'+escape(description)+'</p><div class="card-buttons"><button class="buy">Купити</button><strong class="card-price">'+escape(price)+' ₴</strong></div></div>';
card.querySelector('.buy').onclick=()=>addToCart(card.dataset.id,name,price,restaurantName);
cardsMenu.append(card);
}
function renderRestaurants(){cardsRestaurants.replaceChildren();partners.forEach(createCardRestaurant);}
function showMenu(title,details=''){
cardsMenu.replaceChildren();$('.restaurant-title').textContent=title;
$('.restaurant-info').textContent=details;
$('.container-promo').hidden=true;$('.restaurants').hidden=true;$('.menu').hidden=false;
$('.menu .heading').append(inputSearch);
}
function clearSearchError(){
clearTimeout(searchTimer);inputSearch.classList.remove('search-invalid');inputSearch.removeAttribute('aria-invalid');
}
function searchGoods(event){
if(event.key!=='Enter'||event.isComposing)return;
event.preventDefault();
clearSearchError();
const value=inputSearch.value.trim();
if(!value){
inputSearch.value='';
inputSearch.classList.add('search-invalid');inputSearch.setAttribute('aria-invalid','true');
searchTimer=setTimeout(clearSearchError,1500);
return;
}
console.log('Пошуковий запит:',value);
const query=value.toLowerCase();
const current=++requestId;
showMenu('Результати пошуку','Різна кухня');
$('#status').textContent='Пошук страв...';
getData('./db/partners.json')
.then(data=>Promise.all(data.map(partner=>getData('./db/'+partner.products)
.then(goods=>goods.map(item=>({...item,restaurantName:partner.name}))))))
.then(menus=>{
if(current!==requestId)return;
const resultSearch=menus.flat().filter(item=>item.name.toLowerCase().includes(query));
resultSearch.forEach(createCardGood);
$('#status').textContent=resultSearch.length?'Знайдено страв: '+resultSearch.length:'За запитом «'+value+'» нічого не знайдено.';
})
.catch(error=>{if(current===requestId)$('#status').textContent='Не вдалося виконати пошук. '+error.message;});
window.scrollTo(0,0);
}
async function openGoods(event){const card=event.target.closest('.card-restaurant');if(!card)return;event.preventDefault();if(!login){openAuth();return;}
const restaurant=partners.find(r=>r.products===card.dataset.products);if(!restaurant)return;
const current=++requestId;showMenu(restaurant.name);$('.restaurant-info').innerHTML=info(restaurant);$('#status').textContent='Завантаження меню...';
try{const data=await getData('./db/'+restaurant.products);if(current!==requestId)return;data.forEach(item => createCardGood({...item, restaurantName: restaurant.name}));$('#status').textContent='';}
catch(error){if(current===requestId)$('#status').textContent=error.message;}window.scrollTo(0,0);}
function showRestaurants(){requestId++;clearSearchError();inputSearch.value='';$('.restaurants .heading').append(inputSearch);$('.container-promo').hidden=false;$('.restaurants').hidden=false;$('.menu').hidden=true;$('#status').textContent='';renderRestaurants();}
function renderAuth(){$('#user').textContent=login;$('#auth').hidden=!!login;$('#logout').hidden=!login;$('#cart').hidden=!login;}
function openAuth(){document.querySelectorAll('#loginForm input').forEach(x=>x.classList.remove('invalid'));$('#authDialog').showModal();}
function cartKey(){return 'deliveryFoodCart:'+login;}
function loadCart(){
cart=[];
if(!login)return;
try{
const saved=JSON.parse(localStorage.getItem(cartKey())||'[]');
if(Array.isArray(saved))cart=saved.filter(item=>item&&typeof item.id==='string'&&typeof item.name==='string'&&typeof item.restaurantName==='string'&&item.restaurantName.trim()&&Number.isFinite(item.price)&&item.price>=0&&Number.isSafeInteger(item.count)&&item.count>0);
}catch(error){cart=[];}
}
function saveCart(){if(login)localStorage.setItem(cartKey(),JSON.stringify(cart));}
function updateCart(){saveCart();renderCart();}
function addToCart(id,name,price,restaurantName){
if(!login){openAuth();return;}
price=Number(price);
if(!Number.isFinite(price)||price<0)return;
const item=cart.find(product=>product.id===id);
if(item)item.count++;
else cart.push({id,name,price,count:1,restaurantName:restaurantName||''});
updateCart();
}
function changeCount(id,amount){
const item=cart.find(product=>product.id===id);
if(!item)return;
item.count=Math.max(0,item.count+amount);
if(item.count===0)cart=cart.filter(product=>product.id!==id);
updateCart();
}
$('#auth').onclick=openAuth;
$('#loginForm').onsubmit=e=>{
e.preventDefault();
const inputs=[$('#login'),$('#password')];
inputs.forEach(x=>x.classList.toggle('invalid',!x.value.trim()));
if(inputs.some(x=>!x.value.trim()))return;
login=inputs[0].value.trim();
localStorage.setItem('deliveryFoodLogin',login);
loadCart();
$('#authDialog').close();e.target.reset();renderAuth();renderCart();
};
$('#logout').onclick=()=>{
if($('#cartDialog').open)$('#cartDialog').close();
login='';localStorage.removeItem('deliveryFoodLogin');
cart=[];renderCart();renderAuth();showRestaurants();
};
function formatPrice(price){return new Intl.NumberFormat('uk-UA',{maximumFractionDigits:2}).format(price)+' ₴';}
function renderCart(){
const box=$('#cartItems');box.replaceChildren();
if(!cart.length){const empty=document.createElement('p');empty.className='cart-empty';empty.textContent='Ваш кошик порожній';box.append(empty);}
cart.forEach(item=>{
const row=document.createElement('div');row.className='food-row';row.dataset.id=item.id;
row.innerHTML='<div class="food-name">'+escape(item.name)+(item.restaurantName?'<small>'+escape(item.restaurantName)+'</small>':'')+'</div><strong class="food-price">'+formatPrice(item.price)+'</strong><div class="food-counter"><button type="button" aria-label="Зменшити кількість">−</button><span class="food-count">'+item.count+'</span><button type="button" aria-label="Збільшити кількість">+</button></div>';
const [minus,plus]=row.querySelectorAll('button');
minus.onclick=()=>changeCount(item.id,-1);plus.onclick=()=>changeCount(item.id,1);
box.append(row);
});
const total=cart.reduce((sum,item)=>sum+item.price*item.count,0);
const count=cart.reduce((sum,item)=>sum+item.count,0);
$('#total').textContent='Разом: '+formatPrice(total);
$('#cartCount').textContent=count;
$('#cart').setAttribute('aria-label','Кошик ('+count+')');
$('#order').disabled=!cart.length;
}
$('#cart').onclick=()=>{if(login){renderCart();$('#cartDialog').showModal();}};
$('#clear').onclick=()=>{cart=[];updateCart();$('#cartDialog').close();};
$('#order').onclick=()=>submitOrder({login,cart,address:$('.address').value.trim(),clearCart:()=>{cart=[];updateCart();},formatPrice});
document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d)d.close();});});
cardsRestaurants.addEventListener('click',openGoods);$('#back').onclick=showRestaurants;$('.logo').onclick=e=>{e.preventDefault();showRestaurants();};inputSearch.addEventListener('keydown',searchGoods);inputSearch.addEventListener('input',clearSearchError);
loadCart();renderAuth();renderCart();getData('./db/partners.json').then(data=>{partners=data;renderRestaurants();}).catch(error=>{$('#status').textContent=error.message;});
