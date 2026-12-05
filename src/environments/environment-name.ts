/**
 * Ambiente de la compilación (docs/diseno/marca.md · «Identidad por ambiente», Anexo A del manual de marca).
 * Un solo valor del que salen la banda de ambiente, el favicon, el prefijo del título y el theme-color, para que nunca
 * queden desalineados. En producción la identidad es la del manual v1.0, sin cambios.
 */
export type AppEnvironmentName = 'local' | 'develop' | 'production';
