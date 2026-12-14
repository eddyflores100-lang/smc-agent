'use client';

// Glosario de conceptos SMC en español

const TERMS: { t: string; d: string }[] = [
  { t: 'BOS (Break of Structure)', d: 'Ruptura de estructura: el precio cierra por encima del último máximo relevante (alcista) o por debajo del último mínimo (bajista), confirmando que la tendencia continúa en esa dirección.' },
  { t: 'CHoCH (Change of Character)', d: 'Cambio de carácter: la primera ruptura contra la tendencia vigente. Suele anticipar un giro: si la tendencia era bajista y el precio rompe un máximo, hay posible reversión alcista.' },
  { t: 'Order Block (OB)', d: 'Bloque de órdenes: la última vela en contra antes de un impulso fuerte, donde las instituciones acumularon posiciones. Su zona (verde alcista / roja bajista) suele actuar como soporte o resistencia al ser revisada.' },
  { t: 'FVG (Fair Value Gap)', d: 'Hueco de valor justo: zona donde el precio se movió tan rápido que dejó velas sin solaparse. El precio tiende a volver a "rellenar" ese hueco antes de continuar.' },
  { t: 'Liquidez EQH / EQL', d: 'Zonas donde hay stops acumulados: máximos iguales (EQH) arriba del precio y mínimos iguales (EQL) abajo. Los "dineros inteligentes" las barren (caza de stops) antes de girar el precio. Una línea barrida aparece en gris.' },
  { t: 'Sesión Londres / Nueva York', d: 'Franjas horarias de mayor volumen y liquidez. Las señales generadas en esas sesiones tienen más probabilidad de seguirse; el filtro de confluencia las premia.' },
  { t: 'EMA 50 / EMA 200', d: 'Medias móviles exponenciales: la relación entre ambas indica la tendencia de fondo. EMA50 por encima de EMA200 = tendencia alcista, y viceversa.' },
  { t: 'Calificación A+/A/B/C', d: 'Puntuación del setup según sus confluencias (estructura, OB, FVG, liquidez, sesión, tendencia y R/B). El bot solo ejecuta automáticamente A+ y A por defecto.' },
  { t: 'R/B (riesgo/beneficio)', d: 'Relación entre lo que arriesgas (distancia a SL) y lo que esperas ganar (distancia a TP). R/B 2:1 significa que arriesgas 1 para buscar 2.' },
  { t: 'Freno de emergencia', d: 'Si el Gestor de Riesgo IA detecta score >= 85/100, pausa automáticamente las nuevas entradas del bot hasta que el riesgo baje, protegiendo el capital de la simulación.' },
];

export default function GlossaryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Glosario SMC</h2>
          <button className="mini-btn" onClick={onClose}>Cerrar</button>
        </div>
        <div className="modal-body">
          {TERMS.map((x) => (
            <div className="term" key={x.t}>
              <div className="term-t">{x.t}</div>
              <div className="term-d">{x.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
