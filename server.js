const express = require("express"),
  mysql = require("mysql2/promise");
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "preco_bom",
  dateStrings: true,
  decimalNumbers: true,
  connectionLimit: 10,
});
const app = express();
app.use(express.json());
app.use(express.static(__dirname + "/public"));
const fail = (m, s = 400) => {
  const e = new Error(m);
  e.st = s;
  throw e;
};
const h = (f) => async (req, res) => {
  try {
    res.json((await f(req)) || { ok: 1 });
  } catch (e) {
    res
      .status(e.st || 400)
      .json({
        erro:
          e.code == "ER_DUP_ENTRY"
            ? "Código ou código de barras já cadastrado"
            : e.code == "ER_CHECK_CONSTRAINT_VIOLATED"
              ? "Operação violaria regra de estoque ou preço"
              : e.message,
      });
  }
};
const tx = async (f) => {
  const c = await pool.getConnection();
  try {
    await c.beginTransaction();
    const r = await f(c);
    await c.commit();
    return r;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
};
const one = async (c, s, p) => (await c.query(s, p))[0][0];
const need = (req, ...p) => {
  if (!p.includes(req.u.perfil))
    fail("Perfil sem permissão para esta ação", 403);
};
const mov = async (c, pid, tipo, q, mot, u, ref) => {
  await c.query("UPDATE produtos SET estoque=estoque+? WHERE id=?", [q, pid]);
  await c.query(
    "INSERT INTO movimentacoes_estoque(produto_id,tipo,quantidade,motivo,usuario_id,referencia) VALUES(?,?,?,?,?,?)",
    [pid, tipo, q, mot, u, ref || null],
  );
};
const cm = (c, cid, t, val, vid) =>
  c.query(
    "INSERT INTO movimentacoes_caixa(caixa_id,tipo,valor,venda_id) VALUES(?,?,?,?)",
    [cid, t, val, vid || null],
  );
const GER = ["admin", "gerente"],
  OPS = ["caixa", "gerente", "admin"],
  EST = ["estoquista", "gerente", "admin"];

app.get(
  "/api/usuarios",
  h(
    async () =>
      (await pool.query("SELECT nome,perfil FROM usuarios WHERE ativo=1"))[0],
  ),
);
app.use("/api", async (req, res, next) => {
  try {
    req.u = await one(pool, "SELECT * FROM usuarios WHERE nome=? AND ativo=1", [
      req.get("x-user") || "",
    ]);
    req.u ? next() : res.status(401).json({ erro: "Usuário não autenticado" });
  } catch (e) {
    res.status(500).json({ erro: e.message });
  }
});

app.get(
  "/api/dados",
  h(async () => {
    const q = async (s) => (await pool.query(s))[0];
    const vend = await q(
      "SELECT v.id,DATE(v.data_venda) dia,TIME(v.data_venda) hr,u.nome op,v.caixa_id cx,IFNULL(v.cliente_id,0) cli,v.desconto_pct dsc,v.total,pg.forma pay,IF(v.status='concluida','ok','cancelada') st,v.devolvido dev FROM vendas v JOIN usuarios u ON u.id=v.usuario_id LEFT JOIN pagamentos pg ON pg.venda_id=v.id ORDER BY v.id",
    );
    const it = await q(
      "SELECT venda_id vid,produto_id pid,quantidade q,preco_unitario pr,devolvidos dv FROM itens_venda",
    );
    vend.forEach((s) => {
      s.desc = s.dsc;
      s.it = it.filter((i) => i.vid == s.id);
    });
    const prod = await q(
      "SELECT p.id,p.codigo cod,p.codigo_barras ean,p.nome,c.nome cat,p.preco,p.custo,p.estoque est,p.estoque_minimo minimo,COALESCE(CAST(p.validade AS CHAR),'') val,p.contagem_fisica fis FROM produtos p JOIN categorias c ON c.id=p.categoria_id ORDER BY p.id",
    );
    prod.forEach((p) => (p.min = p.minimo));
    return {
      cats: (await q("SELECT nome FROM categorias ORDER BY id")).map(
        (c) => c.nome,
      ),
      prod,
      vend,
      forn: await q("SELECT id,nome,cnpj,telefone tel FROM fornecedores"),
      cli: await q("SELECT id,nome,cpf,telefone tel FROM clientes"),
      comp: await q(
        "SELECT co.id,co.data_compra dt,f.nome fn,i.produto_id pid,p.nome pn,i.quantidade q,i.custo_unitario c,COALESCE(CAST(i.validade AS CHAR),'') val,u.nome u FROM compras co JOIN itens_compra i ON i.compra_id=co.id JOIN fornecedores f ON f.id=co.fornecedor_id JOIN produtos p ON p.id=i.produto_id JOIN usuarios u ON u.id=co.usuario_id ORDER BY co.id",
      ),
      cx: await q(
        "SELECT c.id,u.nome u,c.aberto_em ab,c.valor_inicial ini,c.fechado_em fim,c.valor_esperado exp,c.valor_informado inf FROM caixas c JOIN usuarios u ON u.id=c.usuario_id ORDER BY c.id",
      ),
      movs: await q(
        "SELECT m.id,m.produto_id pid,m.tipo,m.quantidade q,m.motivo mot,u.nome u,m.data dt FROM movimentacoes_estoque m JOIN usuarios u ON u.id=m.usuario_id ORDER BY m.id",
      ),
      precos: await q(
        "SELECT h.data dt,h.produto_id pid,h.preco_anterior de,h.preco_novo para,u.nome u FROM historico_precos h JOIN usuarios u ON u.id=h.usuario_id ORDER BY h.id",
      ),
      devs: [],
      inv: [],
    };
  }),
);

app.post(
  "/api/produtos",
  h((req) =>
    tx(async (c) => {
      need(req, ...EST);
      const b = req.body,
        ct = await one(c, "SELECT id FROM categorias WHERE nome=?", [b.cat]);
      if (!ct) fail("Categoria inválida");
      const f = [
        b.cod,
        b.ean || null,
        b.nome,
        ct.id,
        b.preco,
        b.custo || 0,
        b.min || 0,
        b.val || null,
      ];
      if (b.id) {
        const o = await one(
          c,
          "SELECT preco FROM produtos WHERE id=? FOR UPDATE",
          [b.id],
        );
        await c.query(
          "UPDATE produtos SET codigo=?,codigo_barras=?,nome=?,categoria_id=?,preco=?,custo=?,estoque_minimo=?,validade=? WHERE id=?",
          [...f, b.id],
        );
        if (+o.preco != +b.preco)
          await c.query(
            "INSERT INTO historico_precos(produto_id,preco_anterior,preco_novo,usuario_id) VALUES(?,?,?,?)",
            [b.id, o.preco, b.preco, req.u.id],
          );
      } else
        await c.query(
          "INSERT INTO produtos(codigo,codigo_barras,nome,categoria_id,preco,custo,estoque_minimo,validade) VALUES(?,?,?,?,?,?,?,?)",
          f,
        );
    }),
  ),
);
app.post(
  "/api/fornecedores",
  h(async (req) => {
    need(req, ...EST);
    const b = req.body;
    if (!b.nome) fail("Informe o nome");
    await pool.query(
      "INSERT INTO fornecedores(nome,cnpj,telefone) VALUES(?,?,?)",
      [b.nome, b.cnpj, b.tel],
    );
  }),
);
app.post(
  "/api/clientes",
  h(async (req) => {
    const b = req.body;
    if (!b.nome) fail("Informe o nome");
    await pool.query("INSERT INTO clientes(nome,cpf,telefone) VALUES(?,?,?)", [
      b.nome,
      b.cpf,
      b.tel,
    ]);
  }),
);
app.post(
  "/api/compras",
  h((req) =>
    tx(async (c) => {
      need(req, ...EST);
      const b = req.body,
        q = +b.q,
        cu = +b.c;
      if (!(q > 0) || !(cu > 0)) fail("Quantidade e custo devem ser positivos");
      const [r] = await c.query(
        "INSERT INTO compras(fornecedor_id,usuario_id,total) VALUES(?,?,?)",
        [b.fid, req.u.id, q * cu],
      );
      const val = b.val || null;
      await c.query(
        "INSERT INTO itens_compra(compra_id,produto_id,quantidade,custo_unitario,validade) VALUES(?,?,?,?,?)",
        [r.insertId, b.pid, q, cu, val],
      );
      if (val)
        await c.query(
          "INSERT INTO lotes(produto_id,compra_id,validade,quantidade) VALUES(?,?,?,?)",
          [b.pid, r.insertId, val, q],
        );
      await c.query(
        "UPDATE produtos SET custo=?,validade=COALESCE(LEAST(validade,?),validade,?) WHERE id=?",
        [cu, val, val, b.pid],
      );
      await mov(
        c,
        b.pid,
        "compra",
        q,
        "Compra #" + r.insertId,
        req.u.id,
        r.insertId,
      );
    }),
  ),
);
app.post(
  "/api/ajustes",
  h((req) =>
    tx(async (c) => {
      need(req, ...EST);
      const b = req.body,
        m = (b.motivo || "").trim();
      if (!m) fail("Informe o motivo do ajuste");
      if (!(+b.novo >= 0)) fail("Estoque inválido");
      const p = await one(
        c,
        "SELECT estoque FROM produtos WHERE id=? FOR UPDATE",
        [b.pid],
      );
      if (+b.novo != p.estoque)
        await mov(c, b.pid, "ajuste", +b.novo - p.estoque, m, req.u.id);
    }),
  ),
);
app.post(
  "/api/inventario",
  h((req) =>
    tx(async (c) => {
      need(req, ...EST);
      for (const i of req.body.contagens) {
        const p = await one(
          c,
          "SELECT estoque FROM produtos WHERE id=? FOR UPDATE",
          [i.pid],
        );
        await c.query("UPDATE produtos SET contagem_fisica=? WHERE id=?", [
          i.fis,
          i.pid,
        ]);
        await c.query(
          "INSERT INTO inventarios(produto_id,qtd_sistema,qtd_fisica,usuario_id) VALUES(?,?,?,?)",
          [i.pid, p.estoque, i.fis, req.u.id],
        );
      }
    }),
  ),
);
app.post(
  "/api/caixas/abrir",
  h((req) =>
    tx(async (c) => {
      need(req, ...OPS);
      const i = +req.body.ini;
      if (!(i >= 0)) fail("Valor inicial inválido");
      if (
        await one(
          c,
          "SELECT id FROM caixas WHERE usuario_id=? AND fechado_em IS NULL",
          [req.u.id],
        )
      )
        fail("Você já possui um caixa aberto");
      const [r] = await c.query(
        "INSERT INTO caixas(usuario_id,valor_inicial) VALUES(?,?)",
        [req.u.id, i],
      );
      await cm(c, r.insertId, "abertura", i);
    }),
  ),
);
app.post(
  "/api/caixas/fechar",
  h((req) =>
    tx(async (c) => {
      need(req, ...OPS);
      const x = await one(
        c,
        "SELECT id FROM caixas WHERE usuario_id=? AND fechado_em IS NULL FOR UPDATE",
        [req.u.id],
      );
      if (!x) fail("Nenhum caixa aberto");
      const esp = (
          await one(
            c,
            "SELECT COALESCE(SUM(valor),0) s FROM movimentacoes_caixa WHERE caixa_id=?",
            [x.id],
          )
        ).s,
        inf = +req.body.inf;
      if (isNaN(inf)) fail("Valor informado inválido");
      await c.query(
        "UPDATE caixas SET fechado_em=NOW(),valor_esperado=?,valor_informado=? WHERE id=?",
        [esp, inf, x.id],
      );
      await cm(c, x.id, "fechamento", 0);
      return { dif: +(inf - esp).toFixed(2) };
    }),
  ),
);
app.post(
  "/api/vendas",
  h((req) =>
    tx(async (c) => {
      need(req, ...OPS);
      const b = req.body,
        u = req.u.id;
      const cxa = await one(
        c,
        "SELECT id FROM caixas WHERE usuario_id=? AND fechado_em IS NULL",
        [u],
      );
      if (!cxa) fail("Abra o caixa antes de vender");
      if (!b.it || !b.it.length) fail("Carrinho vazio");
      const forma = ["Dinheiro", "Cartão", "Pix"].includes(b.pay)
          ? b.pay
          : fail("Forma de pagamento inválida"),
        d = Math.min(100, Math.max(0, +b.desc || 0));
      let sub = 0;
      const L = [];
      for (const i of b.it) {
        const p = await one(
          c,
          "SELECT *,(validade<CURDATE()) vencido FROM produtos WHERE id=? FOR UPDATE",
          [i.pid],
        );
        if (!p || !(i.q > 0)) fail("Item inválido");
        if (p.vencido) fail("Produto vencido: " + p.nome);
        if (i.q > p.estoque) fail("Estoque insuficiente: " + p.nome);
        sub += p.preco * i.q;
        L.push([p, i.q]);
      }
      const total = +(sub * (1 - d / 100)).toFixed(2),
        [r] = await c.query(
          "INSERT INTO vendas(caixa_id,usuario_id,cliente_id,desconto_pct,total) VALUES(?,?,?,?,?)",
          [cxa.id, u, b.cli || null, d, total],
        ),
        id = r.insertId;
      for (const [p, q] of L) {
        await c.query(
          "INSERT INTO itens_venda(venda_id,produto_id,quantidade,preco_unitario) VALUES(?,?,?,?)",
          [id, p.id, q, p.preco],
        );
        await mov(c, p.id, "venda", -q, "Venda #" + id, u, id);
      }
      await c.query(
        "INSERT INTO pagamentos(venda_id,forma,valor) VALUES(?,?,?)",
        [id, forma, total],
      );
      if (forma == "Dinheiro") await cm(c, cxa.id, "venda", total, id);
      return { id, total };
    }),
  ),
);
app.post(
  "/api/vendas/:id/devolver",
  h((req) =>
    tx(async (c) => {
      need(req, ...OPS);
      const id = +req.params.id,
        s = await one(
          c,
          "SELECT v.*,pg.forma FROM vendas v JOIN pagamentos pg ON pg.venda_id=v.id WHERE v.id=? AND v.status='concluida' FOR UPDATE",
          [id],
        );
      if (!s) fail("Venda não encontrada ou cancelada");
      const it = await one(
        c,
        "SELECT * FROM itens_venda WHERE venda_id=? AND produto_id=? AND devolvidos<quantidade LIMIT 1 FOR UPDATE",
        [id, req.body.pid],
      );
      if (!it) fail("Nada a devolver neste item");
      const val = +(it.preco_unitario * (1 - s.desconto_pct / 100)).toFixed(2);
      await c.query(
        "UPDATE itens_venda SET devolvidos=devolvidos+1 WHERE id=?",
        [it.id],
      );
      await c.query("UPDATE vendas SET devolvido=devolvido+? WHERE id=?", [
        val,
        id,
      ]);
      await c.query(
        "INSERT INTO devolucoes(venda_id,produto_id,quantidade,valor,usuario_id) VALUES(?,?,1,?,?)",
        [id, it.produto_id, val, req.u.id],
      );
      await mov(
        c,
        it.produto_id,
        "devolucao",
        1,
        "Devolução venda #" + id,
        req.u.id,
        id,
      );
      if (s.forma == "Dinheiro") await cm(c, s.caixa_id, "devolucao", -val, id);
      return { val };
    }),
  ),
);
app.post(
  "/api/vendas/:id/cancelar",
  h((req) =>
    tx(async (c) => {
      need(req, ...GER);
      const id = +req.params.id,
        s = await one(
          c,
          "SELECT v.*,pg.forma FROM vendas v JOIN pagamentos pg ON pg.venda_id=v.id WHERE v.id=? AND v.status='concluida' FOR UPDATE",
          [id],
        );
      if (!s) fail("Venda não encontrada ou já cancelada");
      for (const i of (
        await c.query("SELECT * FROM itens_venda WHERE venda_id=?", [id])
      )[0])
        if (i.quantidade > i.devolvidos)
          await mov(
            c,
            i.produto_id,
            "cancelamento",
            i.quantidade - i.devolvidos,
            "Cancelamento venda #" + id,
            req.u.id,
            id,
          );
      await c.query("UPDATE vendas SET status='cancelada' WHERE id=?", [id]);
      if (s.forma == "Dinheiro")
        await cm(c, s.caixa_id, "cancelamento", -(s.total - s.devolvido), id);
    }),
  ),
);
const port = process.env.PORT || 3000;
app.listen(port, () => console.log("Preço Bom em http://localhost:" + port));
