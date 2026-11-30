"""Monta o material das lojas: capturas com título, ícone 512 e imagem de destaque 1024x500.
Uso: python artes.py <pasta-das-capturas>   (grava em ../../../loja)"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..', '..'))
LOJA = os.path.join(RAIZ, 'loja')
CAP = sys.argv[1]
AMARELO, ESCURO, CLARO = (255, 194, 26), (28, 31, 35), (250, 247, 240)
TELAS = [
    ('1-inicio', 'Seus orçamentos', 'em um só lugar', ESCURO),
    ('2-montar', 'Monte em poucos', 'toques', AMARELO),
    ('3-lista', 'Seus serviços', 'com preço pronto', ESCURO),
    ('4-pronto', 'Envie no WhatsApp', 'ou em PDF', AMARELO),
    ('5-documento', 'Orçamento com', 'cara profissional', ESCURO),
]
FONTE = r'C:\Windows\Fonts\segoeuib.ttf'
TAM = {'ios': (1290, 2796), 'android': (1080, 1920)}


def arredondar(im, raio):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.width, im.height), radius=raio, fill=255)
    im.putalpha(m)
    return im


for loja, (w, h) in TAM.items():
    os.makedirs(os.path.join(LOJA, loja), exist_ok=True)
    for nome, l1, l2, fundo in TELAS:
        tela = Image.new('RGB', (w, h), fundo)
        d = ImageDraw.Draw(tela)
        cor1 = CLARO if fundo == ESCURO else ESCURO
        cor2 = AMARELO if fundo == ESCURO else ESCURO
        f = ImageFont.truetype(FONTE, round(w * 0.082))
        topo = round(h * 0.045)
        d.text((w / 2, topo), l1, font=f, fill=cor1, anchor='ma')
        d.text((w / 2, topo + w * 0.105), l2, font=f, fill=cor2, anchor='ma')
        y = round(topo + w * 0.29)
        cap = Image.open(os.path.join(CAP, loja, nome + '.png')).convert('RGBA')
        larg = round(w * 0.86)
        alt = round(cap.height * larg / cap.width)
        if alt > h - y - round(h * 0.025):
            alt = h - y - round(h * 0.025)
            larg = round(cap.width * alt / cap.height)
        cap = arredondar(cap.resize((larg, alt), Image.LANCZOS), round(w * 0.045))
        x = (w - larg) // 2
        borda = round(w * 0.012)
        d.rounded_rectangle((x - borda, y - borda, x + larg + borda, y + alt + borda), radius=round(w * 0.055), fill=(10, 11, 13) if fundo == AMARELO else (70, 74, 82))
        tela.paste(cap, (x, y), cap)
        tela.save(os.path.join(LOJA, loja, nome + '.png'))

icone = Image.open(os.path.join(AQUI, '..', '..', 'assets', 'icon-ios-1024.png')).convert('RGB')
icone.resize((512, 512), Image.LANCZOS).save(os.path.join(LOJA, 'icone-512.png'))

dest = Image.new('RGB', (1024, 500), ESCURO)
d = ImageDraw.Draw(dest)
marca = icone.resize((300, 300), Image.LANCZOS)
dest.paste(marca, (60, 100))
d.text((400, 140), 'Pode Fazer', font=ImageFont.truetype(FONTE, 92), fill=CLARO)
d.text((404, 262), 'Orçamento na hora,', font=ImageFont.truetype(FONTE, 46), fill=AMARELO)
d.text((404, 322), 'direto pelo celular', font=ImageFont.truetype(FONTE, 46), fill=AMARELO)
dest.save(os.path.join(LOJA, 'destaque-1024x500.png'))
print('ok', LOJA)
