# Preço Bom – Sistema de Gestão Comercial (Node.js + MySQL)
1. Instale Node 18+ e MySQL 8.0.16+.
2. `mysql -u root -p < schema.sql`  (cria o banco `preco_bom` com as 18 tabelas + dados de exemplo)
3. `npm install`
4. `DB_USER=root DB_PASS=suasenha node server.js`  (Windows PowerShell: `$env:DB_PASS="suasenha"; node server.js`)
5. Abra http://localhost:3000 e escolha um perfil.
Variáveis: DB_HOST, DB_USER, DB_PASS, DB_NAME, PORT.
