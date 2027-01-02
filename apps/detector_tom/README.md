# Ouvido Congregacional

Página única que ouve a música e informa o tom (ex.: Sol maior, G), mesmo com
acompanhamento, várias vozes e barulho em volta. A análise roda no navegador; o áudio
não é gravado nem enviado.

## Como usar

Abra <https://ouvido-congregacional.vercel.app>, entre com seu login, toque em
**Ouvir a música** e libere o microfone. O primeiro resultado sai depois de uns 5 a 10
segundos de música. Se a música mudar, o tom se atualiza (o app lembra os últimos 45 segundos).

## Login e administração

- O administrador cadastra pessoas em **Pessoas**. O app gera o login e uma senha
  provisória, que vale 7 dias e só aparece uma vez.
- No primeiro acesso, a pessoa é obrigada a criar a própria senha.
- **Gerar nova senha** e **Remover** encerram na hora as sessões abertas daquela pessoa.
- As senhas são guardadas só como hash (scrypt), em um arquivo no Vercel Blob privado.

O código fica em `servidor/`. Variáveis na Vercel: `SESSAO_SEGREDO` (assina as sessões) e
`CODIGO_INICIAL` (pedido só para criar o primeiro administrador).

## Acorde do momento

O app mostra o acorde que está soando, em geral uns 2 a 3 segundos depois de a música começar, e o
tom logo em seguida. Só acordes simples, maiores e menores. Com instrumento aparece **Acorde
agora**; só com voz, **Acorde sugerido**, pois a mesma melodia aceita mais de um acorde. Tom e
acorde são decididos juntos, e o acorde some quando a música dá lugar à fala.

No arpejo, as notas que cabem no acorde não o derrubam: ele só troca quando surgem notas de outro
acorde. Os testes de `tests/` medem acerto e número de trocas com áudio sintético.

## Como funciona

1. A cada 0,15 s, o espectro do som é lido e só os picos estreitos, acima do ruído
   vizinho, contam como notas. Assim, voz e instrumentos somam evidência do mesmo tom.
2. Notas que não se sustentam (palmas, fala) e o zumbido de 60 Hz são descartados.
3. O app percebe se há instrumento ou uma voz sozinha. Cada par de tom e acorde tem uma
   probabilidade, que sobe quando explica as notas ouvidas.
4. Caixas de som pequenas cortam o grave; o baixo é deduzido pelos harmônicos que sobram.
5. Só mostra resultado quando há música: notas que seguem uma afinação comum ou uma voz que
   segura as notas. Na fala, a altura desliza o tempo todo.

## Testes

```bash
node --test
```

Os testes usam música e barulho sintetizados.

## Publicar

`servidor/montar.sh` gera a pasta `.vercel/output`, usada como build do projeto
`ouvido-congregacional` na Vercel.
