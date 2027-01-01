# Ouvido Congregacional

Página única que ouve a música e informa o tom (ex.: Sol maior, G), mesmo com
acompanhamento, várias vozes e barulho em volta. A análise roda no navegador; o áudio
não é gravado nem enviado.

## Como usar

Abra <https://ramorimsg-bit.github.io/fastapi/ouvido-congregacional/>, toque em
**Ouvir a música** e libere o microfone. O primeiro resultado sai depois de uns 5 a 10
segundos de música. Se a música mudar, o tom se atualiza (o app lembra os últimos 45 segundos).

## Como funciona

1. A cada 0,15 s, o espectro do som é lido e só os picos estreitos, acima do ruído
   vizinho, contam como notas. Assim, voz e instrumentos somam evidência do mesmo tom.
2. Notas que não se sustentam (palmas, fala) e o zumbido de 60 Hz são descartados.
3. O peso das 12 notas é comparado com os perfis de Temperley dos 24 tons.
4. Se as notas não seguem uma afinação comum, o app diz que não deu para definir.

## Testes

```bash
node --test
```

Os testes usam música e barulho sintetizados.

## Publicar

A página no ar é `ouvido-congregacional/index.html` na branch `gh-pages`.
