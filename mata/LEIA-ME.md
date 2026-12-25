# T3 Code com Spaces, captains, Tasks, Notes e os temas Vidro, Névoa e Mata

Este fork muda só a interface do [T3 Code](https://github.com/pingdotgg/t3code). Ele roda dentro do app de desktop oficial, na versão **0.1.17** (confira em **About T3 Code**).

## Instalar em outro computador

1. Instale o [T3 Code](https://t3.codes/download) e o [Vite+](https://viteplus.dev/guide/). No Windows, pelo PowerShell:

   ```powershell
   irm https://vite.plus/ps1 | iex
   ```

2. Baixe e monte a interface:

   ```powershell
   git clone -c core.longpaths=true --branch spaces --depth 1 https://github.com/teixeirabrunovmt-a11y/t3code.git
   cd t3code
   vp i
   cd apps/web
   vp build
   ```

3. No T3 Code, aperte **Alt**, abra **View → Use Custom Frontend…** e escolha a pasta `apps/web/dist`. Para voltar à interface original, use o mesmo menu.

4. Copie os temas, a partir da raiz do repositório:

   ```powershell
   New-Item -ItemType Directory -Force "$HOME\.t3\userdata\themes"
   Copy-Item mata\vidro\vidro.*, mata\mata3\nevoa.*, mata\mata2\mata.json, mata\mata2\mata.jpg "$HOME\.t3\userdata\themes"
   ```

   Depois escolha **Vidro** (menus em vidro sobre um vale desfocado), **Névoa** (serras com neblina) ou **Mata** (floresta com araucárias) em **Settings → Appearance**.

5. O ícone do atalho é opcional: em **Propriedades → Alterar ícone**, escolha `mata\icon\nevoa-t3.ico`. O anterior, com árvores, é o `mata-t3.ico`.

Spaces, captains, tarefas, anotações, grupos e tags de skills ficam guardados em cada computador. Eles não vêm neste repositório nem passam de um computador para o outro.

## Quando o T3 Code atualizar

O fork acompanha uma versão do app. Siga "Keep your fork up to date" em [docs/user/custom-frontends.md](../docs/user/custom-frontends.md).

## Captains

Você trabalha direto nas threads e chama um captain quando quer que ele leve algo até o fim. Em qualquer thread, clique em **Call captain** e escolha: levar até o fim, conferir o resultado, dividir em partes ou outra coisa. O pedido fica pronto na conversa do captain, e só vai quando você enviar.

Não há nada para configurar: o primeiro clique cria o captain daquele projeto. Para mudar nome, cor, modelo ou instruções, clique com o botão direito no elmo dele. Ele é instruído a perguntar antes de fazer merge ou publicar.

O elmo mostra o estado: olha de um lado para o outro quando está trabalhando, encara você com os olhos coral quando precisa de algo e dorme quando não há nada aberto. Com as animações do sistema desligadas, ele fica parado em cada pose.

## O painel de skills

Dois scripts em `mata/skills/` alimentam o painel Skills & MCPs. Rode os dois uma vez por dia, com uma automação do T3 Code. Nenhum muda as skills.

- `node mata/skills/skill-usage.mjs`: conta quantas vezes cada skill foi usada. `--skip <palavra>` ignora as conversas de pastas com essa palavra.
- `node mata/skills/skill-updates.mjs`: identifica o autor de cada skill e confere se há versão nova. Precisa do `git`.

O autor vem do `npx skills add`. Para skills instaladas de outro jeito, escreva `~/.t3/scratch/skill-sources.json`:

```json
{
  "skills": {
    "minha-skill": { "source": "dono/repo", "name": "nome-la", "author": "Nome que aparece" }
  },
  "unmanaged": ["skill-que-um-app-atualiza"]
}
```

`name` e `author` são opcionais. Para sugerir grupos no painel, escreva `~/.t3/scratch/skill-groups.json` com `{ "version": 1, "id": "1", "groups": [{ "name": "Design", "skills": ["impeccable"] }] }`.

## Mudar o tema ou o ícone

Precisa de Python com `numpy`, `Pillow` e `opencv-python`. Rode cada script dentro da pasta dele.

| Para mudar     | Edite                                                              | Depois rode                                                        |
| -------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| Cores e estilo | `mata2/src/mata.css` e as cores em `mata2/src/build.py`            | `python build.py`, que gera `mata2/mata.json`                      |
| Paisagem       | `mata2/src/paint.py`                                               | `python paint.py`, que gera `mata2/mata.jpg`                       |
| Vidro          | `vidro/src/vidro.css`, `vidro/src/build.py` e `vidro/src/paint.py` | `python paint.py` e `python build.py`, que geram `vidro/vidro.*`   |
| Névoa          | `mata3/src/paint.py` e `mata3/src/build.py`                        | `python paint.py` e `python build.py`, que geram `mata3/nevoa.*`   |
| Ícone          | `bots/nevoaicon.py`                                                | `python brand.py`, que gera `icon/nevoa-t3.ico` e os ícones do app |

`mata2/src/build.py` usa `neon/mata.json` como base, e `mata3/src/build.py` usa `mata2/mata.json`.

A fonte dos títulos é a [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans), sob a licença [SIL OFL](https://openfontlicense.org).
