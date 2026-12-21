# Evaluación del CMO Clinical Extractor en CMO-Migraña (diciembre de 2026)

> **Aviso.** Banco **sintético** redactado por el equipo de desarrollo (34 casos ficticios; ninguna historia real). Mide la mecánica del extractor, **no** su validez clínica. La validación clínica con casos reales desidentificados está **[PENDIENTE: protocolo y revisión por farmacéutico/neurólogo]**.

## Alcance y garantías
- Se añade `src/extractor/adapter.js` (22 variables, declarativo) sobre el núcleo común DS 0.4.0 (`src/cmo-ds/`).
- **No se modifican** `core.mjs` (opciones, pesos, umbrales 19/15, prioridad automática) ni `local-extractor.mjs` (extractor anterior, conservado como línea base): ambos siguen fijados por hash (`test/fixtures/clinical.sha256.json`).
- Toda extracción es una **propuesta pendiente de validación profesional**; solo lo verde con evidencia explícita es confirmable en bloque. Derivadas, manuales y no evaluables nunca son verdes.
- Local, sin red ni almacenamiento persistente; la fecha de referencia se pasa como parámetro.

## Criterio sobre umbrales
Solo se aplican los cortes que **define el modelo** (edad 60, IMC 30, frecuencia <8 / 8-14 / ≥15 días, HIT-6 ≥60 / MIDAS ≥21 para el grado severo, ≥3 fracasos). Donde el modelo dice «según documento» sin cifras (uso excesivo de sintomática, cafeína, interacciones, alto riesgo ISMP, nivel socioeconómico, formación, pluripatología, «cambio relevante»), el extractor anterior aplicaba umbrales externos (ICHD-3, EFSA, IMC OMS) como valor firme. **El adaptador los mantiene solo como pista en revisión, explícitamente marcada, nunca como valor firme**.

## Cobertura por variable
| Resolución | Variables |
|---|---|
| Extraíble | edad, sexo, tipo/frecuencia de migraña, comorbilidad psiquiátrica, efectos adversos, falta de adherencia, hábitos de sueño |
| Derivable (máx. ámbar o específico) | situación reproductiva (varón ⇒ sin embarazo), IMC (peso y talla), impacto HIT-6/MIDAS, comorbilidad no psiquiátrica, vía del preventivo (por fármaco), fracasos (recuento de preventivos fallidos), sintomática y cafeína cuantificadas, cambios de tratamiento, paciente «primera visita» |
| Manual / entrevista | pluripatología, riesgo de interacciones, medicamentos de alto riesgo (ISMP-España), nivel socioeconómico, formación del paciente |

## Resultados (`npm run eval:extractor`)
| Conjunto | Versión | Sensibilidad | VPP | F1 | FN | FP | Firmes correctas/esperadas | Firmes indebidas | Valor erróneo | Errores puntuación | Prioridad sobreestimada | ms/caso |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dev (12) | extractor anterior (local-extractor) | 81,3 % (13/16) | 92,9 % | 86,7 | 3 | 1 | 9/12 | 4 | 1 | 5 | 0 | 0,86 |
| Dev (12) | CMO Clinical Extractor | 100,0 % (16/16) | 100,0 % | 100,0 | 0 | 0 | 11/12 | 0 | 0 | 0 | 0 | 5,05 |
| Eval (22) | extractor anterior (local-extractor) | 69,6 % (32/46) | 94,1 % | 80,0 | 14 | 2 | 22/35 | 6 | 1 | 6 | 2 | 0,30 |
| Eval (22) | CMO Clinical Extractor | 95,7 % (44/46) | 100,0 % | 97,8 | 2 | 0 | 30/35 | 0 | 0 | 0 | 0 | 0,99 |
| Total (34) | extractor anterior (local-extractor) | 72,6 % (45/62) | 93,8 % | 81,8 | 17 | 3 | 31/47 | 10 | 2 | 11 | 2 | 0,13 |
| Total (34) | CMO Clinical Extractor | 96,8 % (60/62) | 100,0 % | 98,4 | 2 | 0 | 41/47 | 0 | 0 | 0 | 0 | 0,74 |

Definiciones: la referencia codifica cada variable como ID de opción, `review` (dudoso, derivado, solo familiar o criterio no definido por el modelo) o sin información. «Firme» = verde con valor; ámbar/rojo = revisión; gris = sin información. Los ms/caso incluyen la compilación inicial de expresiones y no miden rendimiento.

## Lectura crítica (interpretación, no dato)
1. **Lo robusto:** 0 propuestas firmes indebidas, 0 errores de valor/puntuación y 0 sobreestimación de prioridad en este banco, frente a 10 firmes indebidas, 11 errores de puntuación y 2 sobreestimaciones del extractor anterior. Defectos del anterior identificados al leer su código (no todos están representados en el banco) y que el nuevo evita: «migraña desde hace 15 años» leído como edad <18 (que activaría el aviso pediátrico), «sobrepeso» como IMC >30, negación de un solo trastorno psiquiátrico como «No» global, «episódica» como baja frecuencia, un solo fracaso inferido de cualquier mención, «en tratamiento con» como «no es primera visita», «oral» en cualquier contexto como preventivo oral, y días de triptanes como días de cefalea.
2. **Sesgo de la referencia:** la escribió el mismo equipo que el adaptador; el banco de evaluación no es ciego. Sensibilidad 96,8 % / VPP 100 % no deben leerse como rendimiento esperado en práctica real.
3. **Correcciones tras la primera ejecución (transparencia):** el conjunto de evaluación reveló dos defectos del adaptador que se corrigieron: (a) «Triptanes 12 días al mes» se leía como frecuencia de migraña (propuesta firme indebida; ahora no se interpreta como frecuencia); (b) un preventivo oral citado como fracasado («fracaso a topiramato…») generaba una propuesta de vía oral (ahora se excluyen fármacos en frases de fracaso/suspensión/previos). Por ello el conjunto *eval* no es estrictamente ciego. No se modificó ninguna referencia tras ejecutar el adaptador.
4. **Límite de idioma:** el caso E21 (inglés) no se detecta (2 FN); el léxico del núcleo es español **[PENDIENTE]**.
5. **Coste de la prudencia:** 41/47 variables con valor esperado se proponen en verde; el resto queda en ámbar.

## Supuestos a validar clínicamente
- **Edad:** >60 = mayor_60; 60 exacto = hasta_60 (el modelo define «≤60»). <18 ⇒ modelo pediátrico; se propone, pero la herramienta no es aplicable.
- **Sexo:** solo «femenino» puntúa; el modelo dice que «no consta» equivale a «otro», pero el adaptador **no** convierte la ausencia en «otro»: lo decide el profesional.
- **Frecuencia:** días/mes por categorías del modelo. Cronicidad firme solo con ≥15 días **de migraña**, >3 meses documentados (el modelo dice «más de tres meses»); con días de cefalea o sin duración, revisión.
- **Impacto:** HIT-6 ≥60 y/o MIDAS ≥21 ⇒ severo; el modelo no fija cortes para moderado/sustancial **[PENDIENTE: cortes]**: con cifras inferiores se muestra evidencia sin proponer grado.
- **Comorbilidad no psiquiátrica:** cardiovascular (HTA, infarto, ictus o «comorbilidad cardiovascular» explícita) prevalece; dolor crónico solo es un mínimo (amarillo) salvo que se niegue lo cardiovascular; «cardiopatía isquémica», fibromialgia, etc. quedan en revisión (el modelo no los enumera).
- **Comorbilidad psiquiátrica:** el modelo no enumera cuáles **[PENDIENTE]**; se usan términos comunes.
- **Fracasos:** el nombre de la variable dice «anti-CGRP» pero su etiqueta es «Fracasos terapéuticos»; el modelo no precisa si cuenta solo anti-CGRP **[PENDIENTE]**. El recuento por fármacos es un mínimo en revisión.
- **Vía del preventivo:** anticuerpos anti-CGRP por su vía conocida; orales (topiramato, propranolol, amitriptilina…) en revisión porque tienen otras indicaciones; toxina botulínica sin categoría clara **[PENDIENTE]**; categorías simultáneas sin criterio de prevalencia **[PENDIENTE]**.
- **Uso excesivo de sintomática y cafeína:** «cumple criterios» y «elevado/problemático» no están definidos; las cifras se muestran en revisión con la referencia orientativa del extractor anterior (ICHD-3 / >4 consumiciones), nunca firmes **[PENDIENTE: criterio]**.
- **Cambios de tratamiento:** «cambio relevante» sin definir; una mención positiva queda en revisión, «sin cambios» es firme.
- Diccionario de fármacos (se añadieron atogepant y rimegepant al núcleo): **[PENDIENTE: revisión por farmacéutico de hospital]**. Lista ISMP-España no incorporada.
- El PDF fuente del modelo no está en el repositorio (ver `CLINICAL_RULES.md`): las definiciones usadas son las de `core.mjs`.

## Limitaciones
- Sin integración aún en la interfaz (`main.js` sigue usando `local-extractor.mjs`): el panel «Extracción asistida de información clínica» queda **[PENDIENTE]**.
- Texto libre en español; no se evalúan tablas pegadas ni OCR.
- Pruebas: `npm test` (109/109: 89 previas + 20 nuevas). Sin validación clínica externa.

## Reproducir
```bash
npm test
npm run eval:extractor      # añadir -v para ver los errores por caso
node scripts/make-snapshot.mjs   # solo si cambia el banco de referencia
```

## Interfaz: panel «Extracción asistida de información clínica»
Integrado con el componente común del DS (`src/cmo-ds/cmo-extractor-panel.js` + `.css`, clases `.cmo-xp*`, sin `!important`) sobre el adaptador de esta herramienta. Sustituye el analizador anterior de la interfaz (`local-extractor.mjs`, conservado solo para sus pruebas) por el adaptador `src/extractor/adapter.js`. Como `render()` redibuja toda la aplicación, el panel vive en un nodo persistente que se reinserta tras cada render para no perder las decisiones. Confirmar/corregir escribe en `answers` (el motor `scoreCase` no cambia) y marca el campo como «Preestratificación — revisar».
- Confirmar / corregir / rechazar / deshacer / limpiar; icono + texto de estado (✔ ⚠ ✖ ○, sin porcentajes); evidencia con la expresión localizada; «Pregunta sugerida» por variable no firme; entrevista farmacéutica sugerida (reglas locales); análisis de incertidumbre con el algoritmo ORIGINAL (si no es fiable, lo dice).
- Nunca sobrescribe un dato manual sin confirmación explícita; la confirmación en bloque solo incorpora propuestas explícitas ya revisadas; manuales y derivadas nunca son confirmables en bloque.
- El texto pegado se borra al analizar y no se guarda; el contenido dinámico se escapa. **[PENDIENTE]** evaluación de usabilidad con farmacéuticos.
