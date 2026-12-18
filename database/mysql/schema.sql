CREATE DATABASE IF NOT EXISTS aprende_mais_pt
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE aprende_mais_pt;

/* =========================================================================
   1. UTILIZADORES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS utilizadores (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(200) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    hash_palavra_passe VARCHAR(255) NOT NULL,
    tipo_utilizador ENUM('aluno', 'professor', 'administrador') NOT NULL DEFAULT 'aluno',
    estado ENUM('ativo', 'inativo', 'suspenso') NOT NULL DEFAULT 'ativo',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

/* =========================================================================
   2. CURRÍCULO E PERFIS DE ALUNO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS anos_escolares (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(100) NOT NULL,
    nivel VARCHAR(100) NOT NULL,
    UNIQUE KEY uq_anos_escolares_nome_nivel (nome, nivel)
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS perfis_aluno (
    utilizador_id INT UNSIGNED PRIMARY KEY,
    ano_escolar_id INT UNSIGNED NOT NULL,
    objetivo_academico TEXT NULL,
    preferencias_aprendizagem JSON NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_perfis_aluno_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_perfis_aluno_anos_escolares
        FOREIGN KEY (ano_escolar_id) REFERENCES anos_escolares (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS disciplinas (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    ano_escolar_id INT UNSIGNED NOT NULL,
    nome VARCHAR(150) NOT NULL,
    UNIQUE KEY uq_disciplinas_ano_nome (ano_escolar_id, nome),
    CONSTRAINT fk_disciplinas_anos_escolares
        FOREIGN KEY (ano_escolar_id) REFERENCES anos_escolares (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS temas (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    disciplina_id INT UNSIGNED NOT NULL,
    nome VARCHAR(200) NOT NULL,
    descricao TEXT NULL,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE KEY uq_temas_disciplina_nome (disciplina_id, nome),
    CONSTRAINT fk_temas_disciplinas
        FOREIGN KEY (disciplina_id) REFERENCES disciplinas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Temas curriculares de cada disciplina.';

CREATE TABLE IF NOT EXISTS subtemas (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    tema_id INT UNSIGNED NOT NULL,
    nome VARCHAR(200) NOT NULL,
    descricao TEXT NULL,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE KEY uq_subtemas_tema_nome (tema_id, nome),
    CONSTRAINT fk_subtemas_temas
        FOREIGN KEY (tema_id) REFERENCES temas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Matérias específicas organizadas dentro de cada tema curricular.';

/* =========================================================================
   3. CONTEÚDOS E FONTES EDUCATIVAS
   ========================================================================= */

CREATE TABLE IF NOT EXISTS fontes_educativas (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    nome VARCHAR(200) NOT NULL,
    url VARCHAR(2048) NULL,
    versao_documento VARCHAR(100) NULL,
    tipo_acesso VARCHAR(50) NOT NULL,
    ultima_atualizacao DATETIME NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Origens e referências dos conteúdos de aprendizagem.';

CREATE TABLE IF NOT EXISTS documentos (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    fonte_id INT UNSIGNED NULL,
    titulo VARCHAR(255) NOT NULL,
    url VARCHAR(2048) NULL,
    caminho_armazenamento VARCHAR(1024) NULL,
    tipo_mime VARCHAR(100) NULL,
    versao VARCHAR(100) NULL,
    estado_processamento ENUM('pendente', 'em_processamento', 'processado', 'erro')
        NOT NULL DEFAULT 'pendente',
    hash_conteudo CHAR(64) NULL UNIQUE,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_documentos_fontes_educativas
        FOREIGN KEY (fonte_id) REFERENCES fontes_educativas (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS paginas_documento (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    documento_id INT UNSIGNED NOT NULL,
    numero_pagina INT UNSIGNED NOT NULL,
    texto_extraido LONGTEXT NOT NULL,
    metadados JSON NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_paginas_documento_numero (documento_id, numero_pagina),
    CONSTRAINT fk_paginas_documento_documentos
        FOREIGN KEY (documento_id) REFERENCES documentos (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Texto extraído e metadados de cada página de um documento.';

CREATE TABLE IF NOT EXISTS tarefas_ingestao (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    fonte_id INT UNSIGNED NOT NULL,
    documento_id INT UNSIGNED NULL,
    tipo_tarefa ENUM('recolha', 'extracao', 'ocr', 'classificacao', 'indexacao') NOT NULL,
    estado ENUM('pendente', 'em_processamento', 'revisao_necessaria', 'concluida', 'falhou')
        NOT NULL DEFAULT 'pendente',
    tentativas SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    modelo_ia VARCHAR(150) NULL,
    versao_modelo_ia VARCHAR(100) NULL,
    resultado JSON NULL,
    mensagem_erro TEXT NULL,
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    iniciada_em DATETIME NULL,
    concluida_em DATETIME NULL,
    KEY ix_tarefas_ingestao_estado_criada (estado, criada_em),
    CONSTRAINT fk_tarefas_ingestao_fontes_educativas
        FOREIGN KEY (fonte_id) REFERENCES fontes_educativas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_tarefas_ingestao_documentos
        FOREIGN KEY (documento_id) REFERENCES documentos (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Estado e histórico do processamento assíncrono de conteúdos educativos.';

CREATE TABLE IF NOT EXISTS objetivos_aprendizagem (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    subtema_id INT UNSIGNED NOT NULL,
    pagina_documento_id INT UNSIGNED NULL,
    codigo VARCHAR(100) NULL,
    descricao TEXT NOT NULL,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    estado ENUM('pendente', 'validado', 'arquivado') NOT NULL DEFAULT 'pendente',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_objetivos_aprendizagem_subtema_codigo (subtema_id, codigo),
    CONSTRAINT fk_objetivos_aprendizagem_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_objetivos_aprendizagem_paginas_documento
        FOREIGN KEY (pagina_documento_id) REFERENCES paginas_documento (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Objetivos curriculares oficiais associados a subtemas e às respetivas fontes.';

CREATE TABLE IF NOT EXISTS conteudos_aprendizagem (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    subtema_id INT UNSIGNED NOT NULL,
    fonte_id INT UNSIGNED NULL,
    documento_id INT UNSIGNED NULL,
    titulo VARCHAR(255) NOT NULL,
    explicacao LONGTEXT NOT NULL,
    exemplos JSON NULL,
    objetivos_aprendizagem JSON NOT NULL
        COMMENT 'Objetivos didáticos específicos deste conteúdo.',
    dificuldade ENUM('facil', 'media', 'dificil') NOT NULL,
    estado ENUM('rascunho', 'em_revisao', 'publicado', 'arquivado')
        NOT NULL DEFAULT 'rascunho',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY ix_conteudos_aprendizagem_fonte_id (fonte_id),
    KEY ix_conteudos_aprendizagem_documento_id (documento_id),
    CONSTRAINT fk_conteudos_aprendizagem_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_conteudos_aprendizagem_fontes
        FOREIGN KEY (fonte_id) REFERENCES fontes_educativas (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_conteudos_aprendizagem_documentos
        FOREIGN KEY (documento_id) REFERENCES documentos (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Explicações e exemplos de aprendizagem associados a subtemas e às respetivas fontes.';

/* =========================================================================
   4. INTELIGÊNCIA ARTIFICIAL E BASE DE CONHECIMENTO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS fragmentos_documento (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    documento_id INT UNSIGNED NOT NULL,
    numero_fragmento INT UNSIGNED NOT NULL,
    conteudo LONGTEXT NOT NULL,
    quantidade_tokens INT UNSIGNED NULL,
    metadados JSON NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_fragmentos_documento_numero (documento_id, numero_fragmento),
    CONSTRAINT fk_fragmentos_documento_documentos
        FOREIGN KEY (documento_id) REFERENCES documentos (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vetores (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    fragmento_id INT UNSIGNED NOT NULL UNIQUE,
    modelo VARCHAR(150) NOT NULL,
    dimensao INT UNSIGNED NOT NULL,
    valores JSON NOT NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_vetores_fragmentos_documento
        FOREIGN KEY (fragmento_id) REFERENCES fragmentos_documento (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Representações vetoriais dos fragmentos, armazenadas como JSON no MySQL.';

CREATE TABLE IF NOT EXISTS interacoes_ia (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NULL,
    agente VARCHAR(100) NOT NULL,
    modelo VARCHAR(150) NULL,
    mensagem_utilizador TEXT NOT NULL,
    resposta_ia LONGTEXT NULL,
    contexto JSON NULL,
    estado ENUM('iniciada', 'concluida', 'erro') NOT NULL DEFAULT 'iniciada',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_interacoes_ia_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

/* =========================================================================
   5. PLANOS E SESSÕES DE ESTUDO
   ========================================================================= */

CREATE TABLE IF NOT EXISTS planos_estudo (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    objetivo TEXT NULL,
    tipo ENUM('semanal', 'mensal', 'personalizado') NOT NULL DEFAULT 'semanal',
    estado ENUM('rascunho', 'ativo', 'concluido', 'arquivado')
        NOT NULL DEFAULT 'rascunho',
    data_inicio DATE NOT NULL,
    data_fim DATE NULL,
    gerado_por_ia BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY ix_planos_estudo_utilizador_estado (utilizador_id, estado),
    CONSTRAINT fk_planos_estudo_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS disciplinas_plano_estudo (
    plano_id INT UNSIGNED NOT NULL,
    disciplina_id INT UNSIGNED NOT NULL,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (plano_id, disciplina_id),
    CONSTRAINT fk_disciplinas_plano_estudo_planos
        FOREIGN KEY (plano_id) REFERENCES planos_estudo (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_disciplinas_plano_estudo_disciplinas
        FOREIGN KEY (disciplina_id) REFERENCES disciplinas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS temas_plano_estudo (
    plano_id INT UNSIGNED NOT NULL,
    tema_id INT UNSIGNED NOT NULL,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (plano_id, tema_id),
    CONSTRAINT fk_temas_plano_estudo_planos
        FOREIGN KEY (plano_id) REFERENCES planos_estudo (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_temas_plano_estudo_temas
        FOREIGN KEY (tema_id) REFERENCES temas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessoes_estudo (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    plano_id INT UNSIGNED NOT NULL,
    disciplina_id INT UNSIGNED NOT NULL,
    tema_id INT UNSIGNED NULL,
    subtema_id INT UNSIGNED NULL,
    titulo VARCHAR(200) NOT NULL,
    descricao TEXT NULL,
    data_estudo DATE NOT NULL,
    hora_inicio TIME NULL,
    duracao_minutos SMALLINT UNSIGNED NOT NULL,
    ordem_no_dia INT UNSIGNED NOT NULL DEFAULT 0,
    estado ENUM('planeada', 'em_curso', 'concluida', 'cancelada')
        NOT NULL DEFAULT 'planeada',
    concluida_em DATETIME NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_sessoes_estudo_plano_data (plano_id, data_estudo),
    CONSTRAINT fk_sessoes_estudo_planos
        FOREIGN KEY (plano_id) REFERENCES planos_estudo (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_sessoes_estudo_disciplinas
        FOREIGN KEY (disciplina_id) REFERENCES disciplinas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_sessoes_estudo_temas
        FOREIGN KEY (tema_id) REFERENCES temas (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_sessoes_estudo_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

/* =========================================================================
   6. EXAMES, EXERCÍCIOS, PERGUNTAS E AVALIAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS exames (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    documento_id INT UNSIGNED NOT NULL,
    ano_escolar_id INT UNSIGNED NOT NULL,
    disciplina_id INT UNSIGNED NOT NULL,
    ano_realizacao YEAR NOT NULL,
    epoca VARCHAR(50) NULL,
    titulo VARCHAR(255) NOT NULL,
    estado ENUM('em_analise', 'revisao_necessaria', 'validado', 'arquivado')
        NOT NULL DEFAULT 'em_analise',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_exames_documento_ano_epoca (documento_id, ano_realizacao, epoca),
    CONSTRAINT fk_exames_documentos
        FOREIGN KEY (documento_id) REFERENCES documentos (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exames_anos_escolares
        FOREIGN KEY (ano_escolar_id) REFERENCES anos_escolares (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exames_disciplinas
        FOREIGN KEY (disciplina_id) REFERENCES disciplinas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS perguntas_exame (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    exame_id INT UNSIGNED NOT NULL,
    pagina_documento_id INT UNSIGNED NULL,
    numero_pergunta VARCHAR(50) NOT NULL,
    enunciado LONGTEXT NOT NULL,
    opcoes JSON NULL,
    tipo_pergunta ENUM('escolha_multipla', 'resposta_aberta', 'verdadeiro_falso', 'outra')
        NOT NULL DEFAULT 'outra',
    criterios_classificacao LONGTEXT NULL,
    resposta_correta JSON NULL,
    dificuldade ENUM('facil', 'media', 'dificil') NULL,
    confianca_classificacao DECIMAL(4,3) NULL,
    evidencia_classificacao TEXT NULL,
    estado ENUM('pendente', 'revisao_necessaria', 'validada', 'rejeitada')
        NOT NULL DEFAULT 'pendente',
    modelo_ia VARCHAR(150) NULL,
    versao_modelo_ia VARCHAR(100) NULL,
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_perguntas_exame_numero (exame_id, numero_pergunta),
    CONSTRAINT fk_perguntas_exame_exames
        FOREIGN KEY (exame_id) REFERENCES exames (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_perguntas_exame_paginas_documento
        FOREIGN KEY (pagina_documento_id) REFERENCES paginas_documento (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS temas_perguntas_exame (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    pergunta_exame_id INT UNSIGNED NOT NULL,
    tema_id INT UNSIGNED NOT NULL,
    subtema_id INT UNSIGNED NULL,
    objetivo_aprendizagem_id INT UNSIGNED NULL,
    confianca DECIMAL(4,3) NOT NULL,
    evidencia TEXT NOT NULL,
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_temas_perguntas_exame_pergunta (pergunta_exame_id),
    CONSTRAINT fk_temas_perguntas_exame_perguntas
        FOREIGN KEY (pergunta_exame_id) REFERENCES perguntas_exame (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_temas_perguntas_exame_temas
        FOREIGN KEY (tema_id) REFERENCES temas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_temas_perguntas_exame_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_temas_perguntas_exame_objetivos
        FOREIGN KEY (objetivo_aprendizagem_id) REFERENCES objetivos_aprendizagem (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci
  COMMENT='Associação entre perguntas de exames, temas, subtemas e objetivos curriculares.';

CREATE TABLE IF NOT EXISTS exercicios (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    subtema_id INT UNSIGNED NOT NULL,
    conteudo_id INT UNSIGNED NULL,
    titulo VARCHAR(255) NOT NULL,
    instrucoes TEXT NULL,
    dificuldade ENUM('facil', 'media', 'dificil') NOT NULL,
    estado ENUM('rascunho', 'publicado', 'arquivado') NOT NULL DEFAULT 'rascunho',
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_exercicios_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_exercicios_conteudos_aprendizagem
        FOREIGN KEY (conteudo_id) REFERENCES conteudos_aprendizagem (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS perguntas (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    exercicio_id INT UNSIGNED NOT NULL,
    enunciado TEXT NOT NULL,
    tipo ENUM('escolha_multipla', 'resposta_livre', 'verdadeiro_falso') NOT NULL,
    opcoes JSON NULL,
    resposta_correta JSON NOT NULL,
    explicacao_resposta TEXT NULL,
    pontuacao DECIMAL(7,2) NOT NULL DEFAULT 1.00,
    ordem_exibicao INT UNSIGNED NOT NULL DEFAULT 0,
    UNIQUE KEY uq_perguntas_exercicio_ordem (exercicio_id, ordem_exibicao),
    CONSTRAINT fk_perguntas_exercicios
        FOREIGN KEY (exercicio_id) REFERENCES exercicios (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS avaliacoes (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NOT NULL,
    exercicio_id INT UNSIGNED NOT NULL,
    tentativa SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    tipo ENUM('diagnostica', 'formativa', 'sumativa') NOT NULL DEFAULT 'formativa',
    estado ENUM('por_iniciar', 'em_curso', 'concluida', 'expirada')
        NOT NULL DEFAULT 'por_iniciar',
    pontuacao DECIMAL(8,2) NULL,
    pontuacao_maxima DECIMAL(8,2) NULL,
    iniciada_em DATETIME NULL,
    concluida_em DATETIME NULL,
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_avaliacoes_utilizador_exercicio_tentativa
        (utilizador_id, exercicio_id, tentativa),
    CONSTRAINT fk_avaliacoes_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_avaliacoes_exercicios
        FOREIGN KEY (exercicio_id) REFERENCES exercicios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS respostas_aluno (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    avaliacao_id INT UNSIGNED NOT NULL,
    pergunta_id INT UNSIGNED NOT NULL,
    resposta JSON NOT NULL,
    correta BOOLEAN NULL,
    pontuacao_obtida DECIMAL(7,2) NOT NULL DEFAULT 0.00,
    feedback TEXT NULL,
    respondida_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_respostas_aluno_avaliacao_pergunta (avaliacao_id, pergunta_id),
    CONSTRAINT fk_respostas_aluno_avaliacoes
        FOREIGN KEY (avaliacao_id) REFERENCES avaliacoes (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_respostas_aluno_perguntas
        FOREIGN KEY (pergunta_id) REFERENCES perguntas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

/* =========================================================================
   7. PROGRESSO E RECOMENDAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS progresso_aprendizagem (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NOT NULL,
    subtema_id INT UNSIGNED NOT NULL,
    percentagem_conclusao DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    nivel_dominio ENUM('nao_iniciado', 'em_progresso', 'dominado')
        NOT NULL DEFAULT 'nao_iniciado',
    ultima_atividade_em DATETIME NULL,
    atualizado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_progresso_utilizador_subtema (utilizador_id, subtema_id),
    CONSTRAINT fk_progresso_aprendizagem_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_progresso_aprendizagem_subtemas
        FOREIGN KEY (subtema_id) REFERENCES subtemas (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recomendacoes (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NOT NULL,
    conteudo_id INT UNSIGNED NULL,
    exercicio_id INT UNSIGNED NULL,
    tema_id INT UNSIGNED NULL,
    titulo VARCHAR(255) NOT NULL,
    motivo TEXT NULL,
    prioridade ENUM('baixa', 'media', 'alta') NOT NULL DEFAULT 'media',
    estado ENUM('pendente', 'aceite', 'concluida', 'dispensada')
        NOT NULL DEFAULT 'pendente',
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_em DATETIME NULL,
    KEY ix_recomendacoes_utilizador_estado (utilizador_id, estado),
    CONSTRAINT fk_recomendacoes_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_recomendacoes_conteudos
        FOREIGN KEY (conteudo_id) REFERENCES conteudos_aprendizagem (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_recomendacoes_exercicios
        FOREIGN KEY (exercicio_id) REFERENCES exercicios (id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_recomendacoes_temas
        FOREIGN KEY (tema_id) REFERENCES temas (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

/* =========================================================================
   8. CALENDÁRIO E NOTIFICAÇÕES
   ========================================================================= */

CREATE TABLE IF NOT EXISTS calendario_exames (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NULL,
    ano_escolar_id INT UNSIGNED NOT NULL,
    disciplina_id INT UNSIGNED NOT NULL,
    titulo VARCHAR(255) NOT NULL,
    descricao TEXT NULL,
    data_exame DATETIME NOT NULL,
    local_exame VARCHAR(255) NULL,
    criado_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_calendario_exames_data (data_exame),
    CONSTRAINT fk_calendario_exames_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_calendario_exames_anos_escolares
        FOREIGN KEY (ano_escolar_id) REFERENCES anos_escolares (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_calendario_exames_disciplinas
        FOREIGN KEY (disciplina_id) REFERENCES disciplinas (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notificacoes (
    id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    utilizador_id INT UNSIGNED NOT NULL,
    titulo VARCHAR(200) NOT NULL,
    mensagem TEXT NOT NULL,
    tipo VARCHAR(50) NOT NULL,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    agendada_para DATETIME NULL,
    enviada_em DATETIME NULL,
    criada_em DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY ix_notificacoes_utilizador_lida (utilizador_id, lida),
    CONSTRAINT fk_notificacoes_utilizadores
        FOREIGN KEY (utilizador_id) REFERENCES utilizadores (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
