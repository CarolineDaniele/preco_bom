-- Preço Bom
CREATE DATABASE IF NOT EXISTS preco_bom CHARACTER SET utf8mb4;
USE preco_bom;

USE preco_bom;

CREATE TABLE
    usuarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(80) NOT NULL UNIQUE,
        perfil ENUM ('admin', 'gerente', 'estoquista', 'caixa') NOT NULL,
        ativo BOOLEAN NOT NULL DEFAULT 1
    );

CREATE TABLE
    funcionarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT NULL,
        nome VARCHAR(80) NOT NULL,
        cpf VARCHAR(14),
        cargo VARCHAR(40),
        admissao DATE,
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    );

CREATE TABLE
    clientes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(80) NOT NULL,
        cpf VARCHAR(14),
        telefone VARCHAR(20)
    );

CREATE TABLE
    categorias (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(40) NOT NULL UNIQUE
    );

CREATE TABLE
    marcas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(40) NOT NULL UNIQUE
    );

CREATE TABLE
    fornecedores (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nome VARCHAR(80) NOT NULL,
        cnpj VARCHAR(18),
        telefone VARCHAR(20)
    );

CREATE TABLE
    produtos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        codigo VARCHAR(20) NOT NULL UNIQUE,
        codigo_barras VARCHAR(20) NULL UNIQUE,
        nome VARCHAR(100) NOT NULL,
        categoria_id INT NOT NULL,
        marca_id INT NULL,
        preco DECIMAL(10, 2) NOT NULL CHECK (preco > 0),
        custo DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (custo >= 0),
        estoque INT NOT NULL DEFAULT 0 CHECK (estoque >= 0),
        estoque_minimo INT NOT NULL DEFAULT 0,
        validade DATE NULL,
        contagem_fisica INT NULL,
        FOREIGN KEY (categoria_id) REFERENCES categorias (id),
        FOREIGN KEY (marca_id) REFERENCES marcas (id),
        INDEX (nome)
    );

CREATE TABLE
    lotes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        produto_id INT NOT NULL,
        compra_id INT NULL,
        validade DATE NOT NULL,
        quantidade INT NOT NULL,
        FOREIGN KEY (produto_id) REFERENCES produtos (id)
    );

CREATE TABLE
    compras (
        id INT AUTO_INCREMENT PRIMARY KEY,
        fornecedor_id INT NOT NULL,
        usuario_id INT NOT NULL,
        data_compra DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        total DECIMAL(12, 2) NOT NULL,
        FOREIGN KEY (fornecedor_id) REFERENCES fornecedores (id),
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    );

CREATE TABLE
    itens_compra (
        id INT AUTO_INCREMENT PRIMARY KEY,
        compra_id INT NOT NULL,
        produto_id INT NOT NULL,
        quantidade INT NOT NULL CHECK (quantidade > 0),
        custo_unitario DECIMAL(10, 2) NOT NULL,
        validade DATE NULL,
        FOREIGN KEY (compra_id) REFERENCES compras (id),
        FOREIGN KEY (produto_id) REFERENCES produtos (id)
    );

CREATE TABLE
    caixas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT NOT NULL,
        aberto_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        valor_inicial DECIMAL(10, 2) NOT NULL,
        fechado_em DATETIME NULL,
        valor_esperado DECIMAL(10, 2) NULL,
        valor_informado DECIMAL(10, 2) NULL,
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    );

CREATE TABLE
    vendas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        caixa_id INT NOT NULL,
        usuario_id INT NOT NULL,
        cliente_id INT NULL,
        data_venda DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        desconto_pct DECIMAL(5, 2) NOT NULL DEFAULT 0,
        total DECIMAL(12, 2) NOT NULL,
        status ENUM ('concluida', 'cancelada') NOT NULL DEFAULT 'concluida',
        devolvido DECIMAL(12, 2) NOT NULL DEFAULT 0,
        FOREIGN KEY (caixa_id) REFERENCES caixas (id),
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
        FOREIGN KEY (cliente_id) REFERENCES clientes (id),
        INDEX (data_venda)
    );

CREATE TABLE
    itens_venda (
        id INT AUTO_INCREMENT PRIMARY KEY,
        venda_id INT NOT NULL,
        produto_id INT NOT NULL,
        quantidade INT NOT NULL CHECK (quantidade > 0),
        preco_unitario DECIMAL(10, 2) NOT NULL,
        devolvidos INT NOT NULL DEFAULT 0,
        FOREIGN KEY (venda_id) REFERENCES vendas (id),
        FOREIGN KEY (produto_id) REFERENCES produtos (id)
    );

CREATE TABLE
    pagamentos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        venda_id INT NOT NULL,
        forma ENUM ('Dinheiro', 'Cartão', 'Pix') NOT NULL,
        valor DECIMAL(12, 2) NOT NULL,
        simulado BOOLEAN NOT NULL DEFAULT 1,
        FOREIGN KEY (venda_id) REFERENCES vendas (id)
    );

CREATE TABLE
    movimentacoes_caixa (
        id INT AUTO_INCREMENT PRIMARY KEY,
        caixa_id INT NOT NULL,
        tipo ENUM (
            'abertura',
            'venda',
            'devolucao',
            'cancelamento',
            'fechamento'
        ) NOT NULL,
        valor DECIMAL(12, 2) NOT NULL,
        venda_id INT NULL,
        data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (caixa_id) REFERENCES caixas (id)
    );

CREATE TABLE
    movimentacoes_estoque (
        id INT AUTO_INCREMENT PRIMARY KEY,
        produto_id INT NOT NULL,
        tipo ENUM (
            'compra',
            'venda',
            'devolucao',
            'cancelamento',
            'ajuste'
        ) NOT NULL,
        quantidade INT NOT NULL,
        motivo VARCHAR(160) NOT NULL,
        usuario_id INT NOT NULL,
        data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        referencia INT NULL,
        FOREIGN KEY (produto_id) REFERENCES produtos (id),
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
    );

CREATE TABLE
    devolucoes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        venda_id INT NOT NULL,
        produto_id INT NOT NULL,
        quantidade INT NOT NULL,
        valor DECIMAL(10, 2) NOT NULL,
        usuario_id INT NOT NULL,
        data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (venda_id) REFERENCES vendas (id)
    );

CREATE TABLE
    inventarios (
        id INT AUTO_INCREMENT PRIMARY KEY,
        produto_id INT NOT NULL,
        qtd_sistema INT NOT NULL,
        qtd_fisica INT NOT NULL,
        usuario_id INT NOT NULL,
        data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (produto_id) REFERENCES produtos (id)
    );

CREATE TABLE
    historico_precos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        produto_id INT NOT NULL,
        preco_anterior DECIMAL(10, 2) NOT NULL,
        preco_novo DECIMAL(10, 2) NOT NULL,
        usuario_id INT NOT NULL,
        data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (produto_id) REFERENCES produtos (id)
    );

-- Dados iniciais
INSERT INTO
    usuarios (nome, perfil)
VALUES
    ('Melissa', 'admin'),
    ('Julia', 'gerente'),
    ('Caroline', 'estoquista'),
    ('Daniele', 'caixa');

INSERT INTO
    funcionarios (usuario_id, nome, cargo)
SELECT
    id,
    nome,
    perfil
FROM
    usuarios;

INSERT INTO
    categorias (nome)
VALUES
    ('Alimentos'),
    ('Bebidas'),
    ('Limpeza'),
    ('Higiene'),
    ('Outros');

INSERT INTO
    fornecedores (nome, cnpj, telefone)
VALUES
    (
        'Distribuidora Campo Verde',
        '12.345.678/0001-90',
        '(13) 3000-1111'
    ),
    (
        'Bebidas Litoral Ltda',
        '98.765.432/0001-10',
        '(13) 3000-2222'
    ),
    (
        'Limpa Mais Atacado',
        '45.678.912/0001-33',
        '(13) 3000-3333'
    );

INSERT INTO
    clientes (nome, cpf, telefone)
VALUES
    (
        'Maria Oliveira',
        '111.222.333-44',
        '(13) 99999-0001'
    ),
    (
        'João Pereira',
        '555.666.777-88',
        '(13) 99999-0002'
    );

INSERT INTO
    produtos (
        codigo,
        codigo_barras,
        nome,
        categoria_id,
        preco,
        custo,
        estoque,
        estoque_minimo,
        validade
    )
VALUES
    (
        'P001',
        '7891000100001',
        'Arroz 5kg',
        1,
        27.90,
        21.00,
        40,
        15,
        CURRENT_DATE () + INTERVAL 200 DAY
    ),
    (
        'P002',
        '7891000100002',
        'Feijão Carioca 1kg',
        1,
        8.49,
        6.20,
        60,
        20,
       CURRENT_DATE + INTERVAL 150 DAY
    ),
    (
        'P003',
        '7891000100003',
        'Leite Integral 1L',
        1,
        5.29,
        4.10,
        12,
        24,
       CURRENT_DATE + INTERVAL 10 DAY
    ),
    (
        'P004',
        '7891000100004',
        'Iogurte Natural 170g',
        1,
        3.50,
        2.40,
        18,
        10,
       CURRENT_DATE - INTERVAL 2 DAY
    ),
    (
        'P005',
        '7891000100005',
        'Pão de Forma',
        1,
        7.90,
        5.50,
        25,
        10,
       CURRENT_DATE + INTERVAL 5 DAY
    ),
    (
        'P006',
        '7891000100006',
        'Refrigerante Cola 2L',
        2,
        9.99,
        7.00,
        48,
        20,
       CURRENT_DATE + INTERVAL 120 DAY
    ),
    (
        'P007',
        '7891000100007',
        'Suco de Uva 1L',
        2,
        8.50,
        6.00,
        30,
        12,
       CURRENT_DATE + INTERVAL 90 DAY
    ),
    (
        'P008',
        '7891000100008',
        'Cerveja Lata 350ml',
        2,
        4.49,
        3.20,
        120,
        48,
       CURRENT_DATE + INTERVAL 180 DAY
    ),
    (
        'P009',
        '7891000100009',
        'Água Mineral 1,5L',
        2,
        3.00,
        1.80,
        8,
        30,
       CURRENT_DATE + INTERVAL 300 DAY
    ),
    (
        'P010',
        '7891000100010',
        'Detergente 500ml',
        3,
        2.99,
        1.90,
        70,
        20,
       CURRENT_DATE + INTERVAL 500 DAY
    ),
    (
        'P011',
        '7891000100011',
        'Sabão em Pó 1kg',
        3,
        14.90,
        10.50,
        35,
        10,
       CURRENT_DATE + INTERVAL 600 DAY
    ),
    (
        'P012',
        '7891000100012',
        'Desinfetante 2L',
        3,
        8.90,
        5.90,
        22,
        8,
       CURRENT_DATE + INTERVAL 400 DAY
    ),
    (
        'P013',
        '7891000100013',
        'Sabonete',
        4,
        2.20,
        1.30,
        90,
        30,
       CURRENT_DATE + INTERVAL 700 DAY
    ),
    (
        'P014',
        '7891000100014',
        'Creme Dental 90g',
        4,
        5.50,
        3.40,
        45,
        15,
       CURRENT_DATE + INTERVAL 500 DAY
    ),
    (
        'P015',
        '7891000100015',
        'Shampoo 350ml',
        4,
        16.90,
        11.00,
        20,
        8,
       CURRENT_DATE + INTERVAL 450 DAY
    ),
    (
        'P016',
        '7891000100016',
        'Pilha AA c/4',
        5,
        12.90,
        8.50,
        15,
        5,
        NULL
    );

INSERT INTO
    movimentacoes_estoque (produto_id, tipo, quantidade, motivo, usuario_id)
SELECT
    id,
    'ajuste',
    estoque,
    'Estoque inicial',
    1
FROM
    produtos;

INSERT INTO
    lotes (produto_id, validade, quantidade)
SELECT
    id,
    validade,
    estoque
FROM
    produtos
WHERE
    validade IS NOT NULL;