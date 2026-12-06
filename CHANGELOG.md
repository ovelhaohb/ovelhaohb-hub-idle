# Histórico de versões

## 1.3.6 — 2026-12-05

- Barra de endereço editável para navegar para links HTTP e HTTPS na aba ativa.
- Limpeza de cache na primeira abertura desta versão e botão para limpar novamente, preservando cookies e logins.
- Limitação conhecida: alguns jogos podem ficar offline ao minimizar; a investigação continua.

## 1.3.5 — 2026-12-01

- Sugestão de acesso salvo junto aos campos de login reconhecidos, com preenchimento ao selecionar o usuário.
- A sugestão usa as credenciais salvas do jogo e somente aparece na origem cadastrada.
- O botão Login continua disponível para atualizar e copiar os dados salvos.
- Limitação conhecida: alguns jogos podem ficar offline ao minimizar; a investigação continua.

## 1.3.4 — 2026-12-01

- Corrigida a atualização por Ctrl+R, F5 e Ctrl+Shift+R para atuar no jogo selecionado sem recarregar todo o hub.
- Mantida a configuração de atividade em segundo plano no processo de cada jogo.
- Limitação conhecida: alguns jogos podem interpretar a janela minimizada como oculta e ficar offline; o problema continua em investigação.

## 1.3.3 — 2026-11-12

- Aviso de atualização em destaque, com opções para baixar e instalar.
- Atalhos para alternar entre jogos, mesmo com o foco dentro deles.
- Removidos Diagnóstico, Atividade e Texto monitorado, incluindo a verificação periódica das páginas.
- Jogos novos permitem navegação externa por padrão; a configuração dos jogos existentes é preservada.
- Corrigida a descoberta dos testes locais para não executar cópias de backup.

## 1.3.2 — 2026-10-21

- Corrigida a renomeação dos presets de caçada do Drakoria Idle: o Hub usa o formulário do próprio jogo, sem abrir uma segunda caixa nem interceptar sua confirmação.
- Adicionado layout mobile por jogo, com preferência persistente e sessões preservadas.
- Permitida a cópia de resultados para a área de transferência em páginas HTTPS; as demais permissões continuam negadas por padrão.
- Compatibilidade com janelas abertas pelos jogos, incluindo a etapa inicial `about:blank`.
- A proteção opcional contra mudança de domínio também vale para janelas e pop-ups abertos pelo jogo.
- Proteção de commits contra arquivos locais, credenciais e tokens, com verificação antes da publicação.
- Atualizadas as instruções de download para os nomes atuais dos pacotes IdleHub.

Os dados dos jogos e as sessões permanecem no perfil local do aplicativo. Esta atualização não exige recriar os jogos cadastrados.
