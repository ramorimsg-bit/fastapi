# Ouvido Congregacional

Página única que ouve alguém cantando e informa o tom da música (ex.: Lá maior).
A análise roda no navegador; o áudio não é gravado nem enviado.

## Como usar

No computador, abra `index.html` no navegador e libere o microfone. No celular, o
navegador só libera o microfone em endereços `https://`, então hospede o arquivo.

Cante sem acompanhamento por uns 15 segundos e termine no fim de uma frase da música.

## Como funciona

1. O algoritmo YIN mede a frequência da voz 20 vezes por segundo.
2. O desvio médio de afinação é descontado e o tempo em cada uma das 12 notas é somado.
3. A distribuição é comparada com os perfis de Temperley dos 24 tons. Ao parar, a
   última nota desempata tons parecidos.

## Testes

```bash
node --test
```
