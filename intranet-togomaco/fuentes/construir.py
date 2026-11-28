#!/usr/bin/env python3
"""Construye las páginas HTML de la intranet TOGOMA-CO.

Cada página de `paginas/` se une con los estilos (comun.css), las utilidades (comun.js) y los logotipos para
generar un archivo autónomo en `../apps-script/`, listo para pegarse en Apps Script (o abrirse como vista previa).

Uso:  python3 construir.py
La Calculadora (apps-script/Calculadora.html) se mantiene a mano y no pasa por aquí.
"""
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, '..', 'apps-script')


def leer(ruta):
    with open(os.path.join(AQUI, ruta), encoding='utf-8') as f:
        return f.read()


def main():
    css = leer('comun.css')
    logo = leer('logo.b64').strip()
    insignia = leer('insignia.b64').strip()
    comun = leer('comun.js').replace('@@LOGO@@', logo).replace('@@INSIGNIA@@', insignia)
    for archivo in sorted(os.listdir(os.path.join(AQUI, 'paginas'))):
        if not archivo.endswith('.html'):
            continue
        html = leer(os.path.join('paginas', archivo))
        html = html.replace('@@CSS@@', css).replace('@@COMUN@@', comun).replace('@@INSIGNIA@@', insignia)
        destino = os.path.join(SALIDA, archivo[:1].upper() + archivo[1:])
        with open(destino, 'w', encoding='utf-8') as f:
            f.write(html)
        print('listo', os.path.relpath(destino, AQUI), f'({len(html) // 1024} KB)')


if __name__ == '__main__':
    main()
