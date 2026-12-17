# Tarjeta de producto y composición de catálogo

Familias: LM-PRODUCT-CARD, LM-PRICE, LM-SWATCH, LM-LABEL, LM-PRODUCT-LIST y contratos comerciales relacionados. Volver al [catálogo](../README.md).

## Reutilizar el código canónico

El favorito de la aplicación se presenta en la esquina superior derecha de la tarjeta; el tema añade feedback visual y una nota breve al guardar, sin reemplazar el almacenamiento de la aplicación. El texto del quick-add usa 13px y peso 500. En recomendaciones de PDP, la categoría y los valores conocidos de forma/material acotan las sugerencias; no se infiere compatibilidad desde la imagen.

[card-product](../../../snippets/card-product.liquid) ya es reutilizable; **no existe ni hace falta un wrapper `lemoon-ui-card`**. Consumidores: [lemoon-featured-products](../../../sections/lemoon-featured-products.liquid), [main-collection-product-grid](../../../sections/main-collection-product-grid.liquid), [main-search-results](../../../snippets/main-search-results.liquid). El grid, paginación y vacío pertenecen a esas superficies, no a la tarjeta. En la PDP, `lemoon-frame-price-note` recibe `product`, reutiliza `lemoon-frame-classification` y sitúa la aclaración bajo el importe de los marcos en ambos consumidores; omite accesorios. La tarjeta comercial de la galería independiente no es este snippet.

| API existente | Uso |
| --- | --- |
| `card_product`, `section_id` | Product Liquid real e identidad de sección; conservar IDs de enlaces/formularios |
| `recommended_variant` | Opcional para consumidores que elijan una variante explícita: se valida por ID entre las variantes de `card_product`. El quiz actual no lo consume. Inicializa imagen, precio, URL y swatch en la misma variante. Omitido/ajeno conserva el contrato anterior |
| `native_variant_filtering` | La PLP lo transmite cuando hay filtros de variante activos. Inicializa media y opciones desde la variante relevante de Shopify incluso si una selección OR no genera deep link; no cambia las coincidencias |
| `media_aspect_ratio`, `image_shape` | Respetar la geometría y overrides de la superficie, no imponer proporción global |
| `show_secondary_image`, `lazy_load` | Media secundaria y carga diferida; false explícito permite imagen prioritaria donde el dueño lo decida |
| `show_vendor`, `show_rating`, `extend_height`, `horizontal_class` | Opcionales según el contrato actual de card-product |
| `skip_styles` | En un loop, sólo después de que la primera tarjeta haya cargado dependencias; false en primer render |
| `show_quick_add`, `placeholder_image` | Quick add requiere contexto y JS propios; placeholder es demostración, no producto real |

`card-product` compone el bloque de colores mediante `lemoon-product-card-swatches`, con producto, opción de color, variante, indicador de selección explícita y nombre/índice de color pasados por `render`. La extracción conserva el comportamiento y mantiene ambos snippets bajo el límite LiquidComplexity de CI.

Consultar siempre el encabezado y uso real del snippet: también lee settings/request globales y compone precio, labels y swatches. No es una API pura ni prueba de un Product Drop que un objeto de fixture local tenga campos parecidos.

## Ejemplo dentro de una sección con colección real

El contenedor/grid y el caso vacío son del dueño existente; este loop muestra únicamente los renders y la carga única de estilos:

```liquid
{%- for item in collection.products -%}
  {%- assign skip_card_styles = false -%}
  {%- unless forloop.first -%}
    {%- assign skip_card_styles = true -%}
  {%- endunless -%}
  {% render 'card-product', card_product: item, section_id: section.id, show_secondary_image: true, show_vendor: false, show_rating: false, lazy_load: true, skip_styles: skip_card_styles, show_quick_add: false %}
{%- endfor -%}
```

Para precio independiente:

```liquid
{% render 'price', product: product, use_variant: true, show_badges: false %}
```

[price](../../../snippets/price.liquid) compone [lemoon-money](../../../snippets/lemoon-money.liquid) y precios de producto/variante; disponibilidad, descuento y moneda no se inventan en el consumidor. [swatch-input](../../../snippets/swatch-input.liquid) requiere `id`, `name`, valor de opción/SwatchDrop, `product_form_id`, `checked` y estado; preservar el selector de variantes y su contrato de escaping existente. Su `additional_props` legacy no autoriza contenido externo libre ni amplía los contratos nuevos UI. [lemoon-product-card-labels](../../../snippets/lemoon-product-card-labels.liquid) deriva etiquetas de datos reales. Iconos/spinner y [lemoon-carousel-controls](../../../snippets/lemoon-carousel-controls.liquid) siguen siendo sus implementaciones canónicas.

El render de `price` admite `price_variant` junto a `use_variant: true` para la variante ya validada por la tarjeta; omitido mantiene `product.selected_or_first_available_variant`. No pasar objetos de demostración como precios comerciales. El soporte opcional `recommended_variant` permanece para consumidores explícitos y sus pruebas, sin templates de tarjetas ni ranking en el quiz actual.

El quiz navega a `/collections/all` con filtros nativos. La PLP conserva su render canónico, conteos, filtros, ordenación y paginación. En colecciones filtradas, Shopify entrega `product.selected_or_first_available_variant` como la variante relevante y adapta el enlace y la media; conservar esos ProductDrop en vez de elegir otra variante mediante un ranking local. [Referencia oficial](https://shopify.dev/docs/api/liquid/objects/product#product-selected_or_first_available_variant). La selección de swatch, precio y quick-add debe corresponder al mismo contexto. Para LEM-153, el enlace nativo `product.url` identifica la variante filtrada: la tarjeta valida ese ID contra sus propias variantes y usa su media, precio y opciones aunque filtros OR conserven una imagen genérica del producto. Si Shopify omite ese deep link al coincidir varias variantes, `lemoon-plp-product-page` pasa `native_variant_filtering` y la tarjeta inicializa la media desde la variante relevante nativa; las colecciones sin filtros de variante conservan su media editorial. No se combinan fotos o precios de variantes distintas. Una variante sin media usa el fallback neutro; los enlaces swatch eliminan cualquier parámetro `variant` anterior antes de añadir el de destino, conservando otros parámetros. Las pruebas de `style-quiz-card.test.js` verifican ese contrato con entradas simuladas y el soporte opcional de variante explícita; no certifican el índice ni los ProductDrop reales. La [guía del catálogo](../../catalog/style-quiz.md#verificaciones-en-shopify) registra las comprobaciones nativas y los escenarios que quedaron pendientes.

## Dependencias y fronteras comerciales

El layout mantiene tokens → [base](../../../assets/base.css) → [componentes](../../../assets/lemoon-components.css). El dueño de lista carga [component-card.css](../../../assets/component-card.css); card-product incluye precio/rating según opciones y [lemoon-product-card.js](../../../assets/lemoon-product-card.js) salvo `skip_styles`. Con quick add, usar el consumidor real con [quick-add.css](../../../assets/quick-add.css), [quick-add.js](../../../assets/quick-add.js), [product-form.js](../../../assets/product-form.js) y sus dependencias; no activar el flag aislado en una demo.

PLP conserva [lemoon-collection-plp.css](../../../assets/lemoon-collection-plp.css), columnas y responsive locales. PDP/media/tabs conservan `product-media-gallery`, `lemoon-size-guide-content` y [lemoon-pdp-tools.js](../../../assets/lemoon-pdp-tools.js). `quantity-input` y `lemoon-price-slider` tienen límites y dueños distintos. Opciones de variante no son un radio genérico pendiente de inventar.

[buy-buttons](../../../snippets/buy-buttons.liquid), frame-only/select-lenses, configurador/receta, carrito, volumen, pickup y gift card permanecen en sus contratos nativos. `lemoon-ui-action` no los sustituye: formularios, variantes, precios, stock, consentimiento y elegibilidad quedan en el dueño. No concluir desuso por falta de un consumidor estático.

## Estados, accesibilidad y evidencia

Probar frontal/secundaria ausente, imagen pendiente, producto sin media, título largo, precio normal/oferta, agotado y variantes. Mantener nombre accesible, foco de enlaces/acciones, alt, región de precio y estado seleccionado accesible del swatch. Error/loading/disabled de compra pertenecen al formulario y controlador; la tarjeta sola no demuestra recuperación de una operación.

Esta receta documenta código canónico y extracciones acotadas de presentación. Las secciones conservan formularios, controladores y decisiones comerciales. Las pruebas de los seis snippets UI no validan tarjeta, checkout, datos de stock, imágenes de Shopify ni integración de receta. La integración de una nueva lista requiere sus pruebas y contexto real; los estados sintéticos de la [galería](catalogue-states.md) no aportan esa aceptación.


## Impuestos y envío del carrito

[lemoon-cart-tax-note](../../../snippets/lemoon-cart-tax-note.liquid) recibe `cart` y `shipping_policy`; conserva el small tax-note y las ocho combinaciones nativas de duties/taxes/política con sus traducciones HTML. Se reutiliza en main-cart-footer, cart-drawer y quick-order-list. No calcula totales ni envía checkout.

```liquid
{% render 'lemoon-cart-tax-note', cart: cart, shipping_policy: shop.shipping_policy %}
```

## Precio unitario por volumen

[lemoon-product-unit-price](../../../snippets/lemoon-product-unit-price.liquid) presenta el price-per-item de main-product y featured-product. Recibe `variant`, `section_id`, `current_quantity`, `price_breaks` y `base_price` ya formateado. El dueño conserva `product.quantity_price_breaks_configured?`, la ordenación nativa de breaks, el cálculo de cantidad desde cart/min/increment y `variant_price` cuando alimenta el data-text de la tabla posterior. No mover esas asignaciones a render: las variables internas del snippet no vuelven al dueño.

```liquid
{% render 'lemoon-product-unit-price', variant: product.selected_or_first_available_variant, section_id: section.id, current_quantity: current_qty_for_volume_pricing, price_breaks: volume_pricing_array, base_price: variant_price %}
```

Mantener product-info.js/price-per-item.js, `Price-Per-Item-<section>`, data-section-id/data-variant-id, controles Quantity y tabla Volume en su contexto existente. El snippet conserva selección por tramo y compare-at; no sustituye price.liquid ni unit-price.liquid de unidad de medida.

## Respuestas de carrusel y controles Dawn

[lemoon-carousel-results](../../../snippets/lemoon-carousel-results.liquid) recibe `products`, `next_url`, `section_id` y `show_quick_add`. Los dos templates collection.carousel conservan layout none y paginate por 10. La lista compartida conserva productos disponibles con precio positivo y card-product con estilos omitidos, pues el dueño ya carga dependencias. El template normal usa namespace carousel y quick-add false; accesorios usa accessory-carousel y true. Conservar ambos endpoints: lemoon-featured-products.js usa sus respuestas y data-next-page.

```liquid
{% render 'lemoon-carousel-results', products: collection.products, next_url: paginate.next.url, section_id: 'accessory-carousel', show_quick_add: true %}
```

[lemoon-dawn-slider-controls](../../../snippets/lemoon-dawn-slider-controls.liquid) recibe `total` y `class` opcional; lo usan collection-list, featured-blog y multicolumn dentro de slider-component. Cada dueño conserva condiciones de visibilidad/conteos y carga global.js/component-slider.css. Los nombres previous/next y las clases slider-counter son hooks del controlador Dawn; no intercambiarlo con lemoon-carousel-controls, que utiliza data-lemoon-carousel-* y otro controlador.

```liquid
{% render 'lemoon-dawn-slider-controls', total: section.blocks.size, class: 'large-up-hide' %}
```

[consumer-contract.test.js](../../../tests/unit/consumer-contract.test.js) y [consumer-contract.spec.js](../../../tests/e2e/consumer-contract.spec.js) comparan referencias previas de los consumidores y ejercitan estados de precio, impuestos, ordenación y slider en fixtures locales. El límite card-product de las respuestas de carrusel se modela para comprobar parámetros; esas pruebas no acreditan quick-add real, precios/moneda efectivos, Section Rendering de Shopify ni procesamiento de carrito.

En tarjetas con `recommended_variant`, cada swatch sin media propia debe publicar `lemoon-product-fallback.png` como `data-primary-src`, con alt vacío. Una URL vacía deja la galería sin elementos y puede conservar la foto del color anterior aunque cambien precio/enlaces. No usar la foto de otra variante para ese color; la tarjeta sin `recommended_variant` conserva su contrato anterior.

Un `data-secondary-src` explícitamente vacío indica que el color no tiene segunda vista: retirar el estado de hover y las fuentes anteriores, e invalidar cualquier decodificación pendiente. Recuperar `data-lazy-src` solo si el swatch no declara el atributo; los valores secundarios explícitos no heredan el srcset de otro color. Los selectores de espera en `lemoon-components.css` deben prevalecer sobre el hover de `component-card.css`, aunque este se cargue después, para mantener visible la imagen principal.

La vista secundaria inicial se renderiza solo si `card_secondary_media != blank`: Shopify puede representar la ausencia como cadena vacía, distinta de `null`. No pasar ese valor vacío a `image_url`; las pruebas LiquidJS no reproducen necesariamente esta diferencia del render nativo.

## Alineación y entrada del hero PDP

Las composiciones estándar y óptica conservan sus galerías y muestran la información con reveal cuando el ajuste global está activo. La información óptica incorpora 24px de separación superior en escritorio para corresponder al espaciado estándar actual.

## Guía de medidas de PDP

`lemoon-size-guide-content` recibe `product`, `instance_id` y `presentation` opcional. El default presenta dos pestañas inline: Características reúne los atributos disponibles, talla, ajuste y rostros sugeridos; Medidas muestra una sola lista de valores mm y el esquema A–E solo cuando existe alguna medida válida. Las instrucciones para comparar siguen en la guía; ambos shells pasan `presentation: 'dialog'` para la guía continua bajo el H2 nativo. No crear otro motor de diálogo ni repetir características o cuerpo CMS en el modal.

```liquid
{% render 'lemoon-size-guide-content', product: product, instance_id: drawer_instance_id, presentation: 'dialog' %}
{% render 'lemoon-frame-dimensions', dimensions: dimensions, demo_dimensions: demo_dimensions %}
```

`custom.frame_dimensions.value` es el dueño de los cinco números JSON positivos `frame_width`, `lens_width`, `bridge`, `lens_height` y `temple`, en mm. La tabla inline omite cifras inválidas y mantiene avisos parciales/vacíos. El modal conserva una única lista A–E con nombres/valores y — para ausencias debajo del frontal/lateral. Nunca derivar cifras de `custom.frame_width` textual, talla, estilo o el ejemplo educativo. La etiqueta exacta `lemoon-measurements-demo` activa el aviso solo cuando hay datos válidos. En óptica la única sección inline ocupa la columna de detalles junto a los acordeones, conservando SKU.

Los hosts cargan `component-lemoon-size-guide.css` una vez y mantienen su CSS/JS PDP. Dibujo frontal/lateral con `product_measurements: true` solo en el modal; la página conserva referencias genéricas e instrucciones de `lemoon-measurement-definitions`. `lemoon-size-guide-comparison` acepta `annotated_temple: true` para el grabado/indicador y nota bajo la perspectiva; `show_rows: false` omite las tres filas educativas solo en el acordeón del modal. Los defaults mantienen la página aprobada. Conservar paths originales, IDs por instancia y texto HTML legible; el ejemplo52 □18–145 no rellena medidas de producto.

El `details` cerrado con chevron contiene la comparación y la ayuda final. El enlace usa la página seleccionada solo con URL, `published_at` y template `guia-medidas`; en otro caso usa `/pages/como-medir-tus-anteojos` con raíz localizada. La ayuda queda oculta y fuera del límite de foco mientras el acordeón esté cerrado. El margen superior usa `--lemoon-space-6`; al desplegarse, el summary llega al área bajo la X (`--lemoon-space-4` + `--lemoon-size-touch` + `--lemoon-space-3`,72px base), con chevron al extremo derecho. La altura mínima calculada permite esa alineación incluso en paneles altos.

Los dos handlers existentes llaman `prepareOpen()` antes de `showModal()` y reinician `scrollTop` a0. La preparación invalida cierres pendientes; el cierre nativo espera su salida CSS para plegar sin saltos. Reabrir durante la salida también inicia cerrado. `toggle` solo desplaza el drawer, respeta movimiento reducido y no reenfoca summary si el usuario ya avanzó con Tab. Mantener cierre animado, Escape, foco restaurado y otros diálogos sin cambios. En móvil≤749px rige la hoja inferior compartida; escritorio conserva480px a la derecha.

Verificar valores completos/parciales/ausentes/inválidos/demo, IDs únicos, foco/teclado, cierre/reapertura rápida, scroll interno y reflow320px/texto200%. [La receta educativa](guide-help.md) y [la validación final](../../qa/lem-129-105-validation.md) completan el contrato. Fixtures locales no sustituyen QA ni asignaciones nativas Shopify.
