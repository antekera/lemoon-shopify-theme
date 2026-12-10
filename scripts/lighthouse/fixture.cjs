'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {hash} = require('./core.cjs');
const fixtureDir = path.join(__dirname, 'fixtures');
const manifest = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'manifest.json')));
function mismatch(field, expected, actual, product) {
  const error = Error(`Synthetic fixture mismatch: ${field}`);
  error.diagnostic = {field, ...(product ? {product} : {}), expected, actual:actual === undefined ? null : actual};
  throw error;
}
function equal(field, expected, actual, product) {
  if (JSON.stringify(expected) !== JSON.stringify(actual)) mismatch(field,expected,actual,product);
}
function verifyFixture(data, c) {
  const m = manifest, col = data.collectionByHandle;
  equal('config.product',m.products[0].handle,c.product);
  equal('config.collection',m.collection.handle,c.collection);
  if (!col) mismatch('collection','present',null);
  for (const key of ['handle','title','sortOrder']) equal(`collection.${key}`,m.collection[key],col[key]);
  equal('products.count',m.products.length,data.products.nodes.length);
  equal('collection.productHandles',[...m.collection.productHandles].sort(),col.products.nodes.map(n => n.handle).sort());
  const images = [];
  for (const expected of m.products) {
    const handle = expected.handle, p = data.products.nodes.find(p => p.handle === handle);
    if (!p) mismatch('product','present',null,handle);
    for (const key of ['title','vendor','productType']) equal(`product.${key}`,expected[key],p[key],handle);
    equal('product.status','ACTIVE',p.status,handle);
    equal('product.tags',expected.tags,[...p.tags].sort(),handle);
    // Product.publishedAt is Online Store-specific; password protection can null onlineStoreUrl.
    const publishedAt = typeof p.publishedAt === 'string' ? Date.parse(p.publishedAt) : NaN;
    if (!Number.isFinite(publishedAt) || publishedAt > Date.now()) mismatch('product.publishedAt','valid Online Store publication timestamp at or before verification',p.publishedAt,handle);
    for (const [key, value] of Object.entries(expected.metafields)) {
      const actual = key === 'custom.lens_compatible' ? p.lens : p.fixture;
      if (!actual) mismatch(key,value,null,handle);
      for (const part of ['type','value']) equal(`${key}.${part}`,value[part],actual[part],handle);
    }
    const options = p.options.map(o => ({name:o.name,values:o.values}));
    equal('product.options',expected.options,options,handle);
    for (const [index,v] of p.variants.nodes.entries()) {
      const actual = {inventoryPolicy:v.inventoryPolicy,tracked:v.inventoryItem?.tracked,requiresShipping:v.inventoryItem?.requiresShipping,taxable:v.taxable,compareAtPrice:v.compareAtPrice};
      for (const [key,value] of Object.entries({inventoryPolicy:'CONTINUE',tracked:false,requiresShipping:true,taxable:false,compareAtPrice:null})) equal(`variants[${index}].${key}`,value,actual[key],handle);
    }
    const variants = p.variants.nodes.map(v => ({title:v.title,price:String(Number(v.price)),sku:v.sku})).sort((a,b) => a.sku.localeCompare(b.sku));
    equal('product.variants',expected.variants.map(v => ({...v,price:String(Number(v.price))})).sort((a,b) => a.sku.localeCompare(b.sku)),variants,handle);
    equal('media.count',1,p.media?.nodes?.length,handle);
    const media = p.media.nodes[0];
    equal('media.type','MediaImage',media.__typename,handle);
    if (!media.id || !media.image) mismatch('media.image','present',null,handle);
    const image = media.image;
    for (const [key,value] of Object.entries({width:expected.image.width,height:expected.image.height,altText:expected.image.alt})) equal(`image.${key}`,value,image[key],handle);
    equal('localImage.sha256',expected.image.sha256,hash(fs.readFileSync(path.join(fixtureDir,expected.image.file))),handle);
    if (!media.originalSource?.url) mismatch('media.originalSource','present',null,handle);
    images.push({url:media.originalSource.url,product:handle,pixelSha256:expected.image.pixelSha256,width:expected.image.width,height:expected.image.height});
  }
  equal('localSettings.sha256',m.settingsSha256,hash(fs.readFileSync(path.join(fixtureDir,'settings.json'))));
  return images;
}
async function verifyRemoteFixture(c, graphql, fetchImage = fetch) {
  const data = await graphql(`query Fixture($collection: String!) {
    shop { id myshopifyDomain currencyCode }
    products(first: 13) { nodes { handle title status vendor productType tags publishedAt options { name values }
      lens: metafield(namespace: "custom", key: "lens_compatible") { type value }
      fixture: metafield(namespace: "custom", key: "lighthouse_fixture") { type value }
      variants(first: 3) { nodes { title price sku compareAtPrice taxable inventoryPolicy inventoryItem { tracked requiresShipping } } }
      media(first: 2) { nodes { __typename ... on MediaImage { id image { width height altText } originalSource { url } } } }
    } }
    collectionByHandle(handle: $collection) { handle title sortOrder products(first: 13) { nodes { handle } } }
  }`, {collection:c.collection});
  for (const [key,value] of Object.entries({id:`gid://shopify/Shop/${manifest.shopId}`,myshopifyDomain:c.store,currencyCode:'CLP'})) equal(`shop.${key}`,value,data.shop[key]);
  for (const image of verifyFixture(data,c)) {
    const url = new URL(image.url);
    const sourceHosts = ['cdn.shopify.com','shopify-shop-assets.storage.googleapis.com'];
    if (url.protocol !== 'https:' || !sourceHosts.includes(url.hostname) || url.port || url.username || url.password) mismatch('image.origin','approved Shopify original source host',url.origin,image.product);
    // originalSource is short-lived and signed; preserve its authentication query.
    // The processed Image.url can negotiate JPEG even with Accept: image/png.
    let response, bytes;
    try {
      response = await fetchImage(url, {headers:{Accept:'image/png'},signal:AbortSignal.timeout(60000),redirect:'error'});
      if (response.ok) bytes = Buffer.from(await response.arrayBuffer());
    } catch {
      mismatch('image.fetch','completed HTTPS response','network or body read failed',image.product);
    }
    if (!response.ok) mismatch('image.httpStatus',200,response.status,image.product);
    verifyImage(bytes,image);
  }
}
function verifyImage(bytes, expected) {
  // Shopify may insert metadata/recompress PNGs. Decode with the locked decoder and
  // compare exact RGBA pixels; never enroll an unknown CDN hash during a gate run.
  const {PNG} = require('pngjs');
  if (bytes.length < 24 || bytes.length > 5*1024*1024) mismatch('image.byteLength','24..5242880',bytes.length,expected.product);
  equal('image.signature','89504e470d0a1a0a',bytes.subarray(0,8).toString('hex'),expected.product);
  equal('image.width',expected.width,bytes.readUInt32BE(16),expected.product);
  equal('image.height',expected.height,bytes.readUInt32BE(20),expected.product);
  let decoded;
  try { decoded = PNG.sync.read(bytes,{checkCRC:true}); }
  catch { mismatch('image.decode','valid PNG with matching CRC','invalid PNG',expected.product); }
  equal('image.decodedWidth',expected.width,decoded.width,expected.product);
  equal('image.decodedHeight',expected.height,decoded.height,expected.product);
  equal('image.pixelSha256',expected.pixelSha256,hash(decoded.data),expected.product);
}
module.exports = {manifest, verifyFixture, verifyRemoteFixture, verifyImage, fixtureDir};
