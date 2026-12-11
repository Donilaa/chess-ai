# Ajedrez AI

Juego de ajedrez completo en el navegador con motor FIDE, inteligencia artificial (Minimax + Poda Alpha-Beta + Quiescence Search) y soporte para 2 jugadores locales.

## Características
- **Reglas FIDE completas**: enroque corto/largo, captura al paso (*en passant*), promoción de peón, jaque, jaque mate, ahogado, triple repetición, regla de 50 jugadas y material insuficiente.
- **IA en Web Worker**: 3 niveles de dificultad (`Fácil`, `Medio`, `Difícil`) que no bloquean la interfaz.
- **Interfaz moderna**: modo oscuro, piezas SVG nítidas, clic o arrastrar y soltar, historial en notación algebraica (SAN), piezas capturadas y ventaja material, sonidos con Web Audio API y atajos de teclado (`Z` deshacer, `F` voltear tablero).
- **Cero dependencias de compilación**: listo para ejecutarse en **GitHub Pages**.

## Pruebas automatizadas
Ejecuta las pruebas del motor (incluyendo Perft 1-3 en posición inicial y Kiwipete):

```bash
node test.mjs
```
