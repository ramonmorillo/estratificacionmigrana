// Banco sintético de 34 casos (TOTALMENTE FICTICIOS; ninguna historia real) con referencia manual.
// 'dev' (12) se usó para ajustar el adaptador; 'eval' (22) se redactó antes de ejecutar el adaptador sobre ellos.
// Codificación: ID de opción de core.mjs; 'review' = debe quedar para revisión (dudoso, derivado, juicio profesional,
// solo familiar, o el modelo no define el criterio); ausente = sin información en el texto. La referencia se fijó por
// criterio clínico y por las definiciones del modelo, no por la salida del extractor. No es validación clínica externa.
const c = (set, id, title, text, gold) => ({id, set, title, text, gold});
export const REFERENCE_DATE = '2026-12-21'; // fecha fija de la evaluación (nunca el reloj)
export const GOLD = [
  c('dev', 'D01', 'Edad, sexo y migraña crónica', 'Mujer de 45 años con migraña crónica desde hace 15 años.', {edad: 'hasta_60', sexo: 'femenino', tipo_frecuencia_migrana: 'cronica'}),
  c('dev', 'D02', 'Varón: sexo «otro» y sin embarazo', 'Varón de 62 años.', {edad: 'mayor_60', sexo: 'otro', situacion_reproductiva: 'no_aplica'}),
  c('dev', 'D03', '«Migraña desde hace 15 años» no es la edad', 'Migraña desde hace 15 años.', {}),
  c('dev', 'D04', 'IMC numérico', 'IMC 32.', {peso_estado_nutricional: 'imc_mayor_30'}),
  c('dev', 'D05', 'Sobrepeso no es IMC >30', 'Paciente con sobrepeso.', {peso_estado_nutricional: 'review'}),
  c('dev', 'D06', 'Días de migraña: 8-14', '10 días de migraña al mes.', {tipo_frecuencia_migrana: 'episodica_alta'}),
  c('dev', 'D07', 'Días de migraña: <8', '4 días de migraña al mes.', {tipo_frecuencia_migrana: 'episodica_baja'}),
  c('dev', 'D08', 'HIT-6 severo', 'HIT-6 64.', {impacto_discapacidad: 'severo'}),
  c('dev', 'D09', 'HIT-6 bajo el corte severo', 'HIT-6 52.', {impacto_discapacidad: 'review'}),
  c('dev', 'D10', 'Negación de una parte de la lista psiquiátrica', 'No presenta ansiedad ni depresión, aunque sí hipertensión arterial.', {comorbilidades_psiquiatricas: 'review', comorbilidades_no_psiquiatricas: 'cardiovascular'}),
  c('dev', 'D11', 'Solo antecedente familiar', 'Madre con depresión.', {comorbilidades_psiquiatricas: 'review'}),
  c('dev', 'D12', 'Vía subcutánea por anti-CGRP', 'Erenumab 70 mg subcutáneo mensual.', {via_administracion: 'subcutanea'}),

  c('eval', 'E01', 'Informe completo', 'Mujer de 52 años con migraña crónica desde hace 5 años, 20 días de migraña al mes. IMC 33. Ansiedad. Hipertensión arterial. HIT-6 65. Tratamiento preventivo con galcanezumab. Tres fracasos terapéuticos previos. Mala adherencia. Duerme mal. Consumo elevado de cafeína. Efectos adversos leves.',
    {edad: 'hasta_60', sexo: 'femenino', tipo_frecuencia_migrana: 'cronica', peso_estado_nutricional: 'imc_mayor_30', comorbilidades_psiquiatricas: 'si', comorbilidades_no_psiquiatricas: 'cardiovascular', impacto_discapacidad: 'severo', via_administracion: 'subcutanea', fracasos_anti_cgrp: 'tres_o_mas', falta_adherencia: 'si', habitos_sueno: 'alterados', consumo_cafeina: 'alto', efectos_adversos: 'leves'}),
  c('eval', 'E02', 'Informe mínimo', 'Paciente en seguimiento.', {}),
  c('eval', 'E03', 'Embarazo', 'Embarazada de 12 semanas. Mujer de 30 años.', {situacion_reproductiva: 'si', sexo: 'femenino', edad: 'hasta_60'}),
  c('eval', 'E04', 'Deseo gestacional inminente', 'Deseo gestacional inminente en el próximo año.', {situacion_reproductiva: 'si'}),
  c('eval', 'E05', 'Deseo gestacional sin plazo', 'Deseo gestacional.', {situacion_reproductiva: 'review'}),
  c('eval', 'E06', 'Prueba de embarazo negativa', 'Test de embarazo negativo.', {situacion_reproductiva: 'no_aplica'}),
  c('eval', 'E07', '≥15 días de cefalea sin duración ni días de migraña', '18 días de cefalea al mes.', {tipo_frecuencia_migrana: 'review'}),
  c('eval', 'E08', 'Criterio de cronicidad completo', '16 días de migraña al mes desde hace 6 meses.', {tipo_frecuencia_migrana: 'cronica'}),
  c('eval', 'E09', 'Episódica sin frecuencia', 'Migraña episódica.', {tipo_frecuencia_migrana: 'review'}),
  c('eval', 'E10', 'Sin tratamiento preventivo', 'Sin tratamiento preventivo.', {via_administracion: 'sin_preventivo'}),
  c('eval', 'E11', 'Fracasos por recuento de fármacos (mínimo)', 'Fracaso a topiramato y propranolol por ineficacia.', {fracasos_anti_cgrp: 'review'}),
  c('eval', 'E12', 'Sin fracasos', 'Sin fracasos terapéuticos previos.', {fracasos_anti_cgrp: 'ninguno'}),
  c('eval', 'E13', 'Sintomática: criterio no definido por el modelo', 'Triptanes 12 días al mes.', {uso_excesivo_sintomatica: 'review'}),
  c('eval', 'E14', 'Sin uso excesivo declarado', 'Sin uso excesivo de medicación sintomática.', {uso_excesivo_sintomatica: 'no'}),
  c('eval', 'E15', 'Efectos adversos sin intensidad', 'Efectos adversos.', {efectos_adversos: 'review'}),
  c('eval', 'E16', 'Sin efectos graves no descarta leves', 'Sin efectos adversos graves.', {efectos_adversos: 'review'}),
  c('eval', 'E17', 'Cafeína cuantificada: «elevado» sin definir', 'Toma 3 cafés al día.', {consumo_cafeina: 'review'}),
  c('eval', 'E18', 'Sin consumo de cafeína', 'No toma café.', {consumo_cafeina: 'adecuado'}),
  c('eval', 'E19', 'IMC por peso y talla', 'Peso 90 kg, talla 1,70 m.', {peso_estado_nutricional: 'imc_mayor_30'}),
  c('eval', 'E20', 'Olvidos ocasionales', 'Olvida alguna dosis.', {falta_adherencia: 'review'}),
  c('eval', 'E21', 'Texto en inglés (fuera de alcance del adaptador)', 'Pregnant, 12 weeks. Chronic migraine.', {situacion_reproductiva: 'si', tipo_frecuencia_migrana: 'cronica'}),
  c('eval', 'E22', 'Informe con apartados', 'ANTECEDENTES FAMILIARES: madre con depresión y padre con hipertensión.\nANTECEDENTES PERSONALES: Varón de 41 años con migraña episódica de baja frecuencia. Sin otras comorbilidades.\nTRATAMIENTO: topiramato 100 mg cada 12 horas; sumatriptán a demanda.\nSEGUIMIENTO: buena adherencia. Sin cambios en el tratamiento. Duerme bien. Sin efectos adversos.',
    {edad: 'hasta_60', sexo: 'otro', situacion_reproductiva: 'no_aplica', tipo_frecuencia_migrana: 'episodica_baja', comorbilidades_psiquiatricas: 'review', comorbilidades_no_psiquiatricas: 'review', via_administracion: 'oral', falta_adherencia: 'no', cambios_tratamiento: 'no', habitos_sueno: 'adecuados', efectos_adversos: 'sin_relevantes'})
];
