# Granja Tuiuiu — app de gestão

App da granja (produção, vendas, despesas, caixa, estoque, relatórios).

- **index.html** — o app.
- **config.js** — configuração do Firebase (banco de dados e login).
- **precos.json** — preços do ovo (CEASA Minas, Grande BH) e de milho e soja (Agrolink, Patos de Minas). Atualizado sozinho.
- **scripts/precos.js** e **.github/workflows/precos.yml** — rotina que atualiza os preços de segunda a sábado, às 16h43 e 19h43.
- **manifest.webmanifest**, **sw.js** e os ícones — fazem o site virar um app instalável no celular.
