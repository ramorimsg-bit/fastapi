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

Depois de descobrir o tom, o app mostra o acorde que está soando. Só acordes simples, maiores
e menores. Quando há instrumento, aparece **Acorde agora**. Quando só há voz, aparece **Acorde
sugerido**: uma sugestão que combina com a melodia e o tom, pois a mesma melodia aceita mais de
um acorde.

Nos ensaios com áudio sintético, a partir de 1 s depois de cada troca: 99% de acerto com voz e
instrumento, 97% com muito barulho e 62% só com voz (`tests/acordes.test.js`).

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

`servidor/montar.sh` gera a pasta `.vercel/output`, usada como build do projeto
`ouvido-congregacional` na Vercel.
