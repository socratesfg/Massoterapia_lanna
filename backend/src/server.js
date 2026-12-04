
import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { existsSync } from "fs";

// Caminhos do projeto
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, "..");
const projectRoot = path.resolve(backendRoot, "..");

// Carrega as configurações privadas
const envLocal = path.join(projectRoot, ".env.local");
const envBackend = path.join(backendRoot, ".env");

if (existsSync(envLocal)) {
  dotenv.config({ path: envLocal });
}

if (existsSync(envBackend)) {
  dotenv.config({ path: envBackend, override: false });
}

// Inicializa o cliente somente depois de carregar as variáveis
const { supabase } = await import("./services/supabase.js");

// Inicialização do servidor
const app = express();
const PORT = process.env.PORT || 3000;

// Segurança e comunicação
app.use(helmet());

app.use(
  cors({
    origin: process.env.FRONTEND_URL
      ? [process.env.FRONTEND_URL]
      : [
          "http://localhost:5500",
          "http://127.0.0.1:5500",
          "http://localhost:5501",
          "http://127.0.0.1:5501",
          "http://localhost:3000",
          "http://127.0.0.1:3000"
        ]
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Rota inicial da API
app.get("/api", (req, res) => {
  res.json({
    message: "API do BEMVIVER funcionando!",
    version: "1.0.0"
  });
});

// Rota para verificar a saúde do servidor
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "online",
    message: "Servidor funcionando corretamente."
  });
});

// Teste de conexão com o Supabase
app.get("/api/supabase/health", async (req, res) => {
  try {
    const { error } = await supabase
      .from("profiles")
      .select("id", { head: true, count: "exact" });

    if (error) {
      console.error(
        "Falha na conexão com Supabase:",
        error.message
      );

      return res.status(503).json({
        status: "error",
        message: "Não foi possível consultar o banco de dados."
      });
    }

    return res.status(200).json({
      status: "connected",
      message: "Backend conectado ao Supabase com sucesso!"
    });

  } catch (error) {
    console.error("Erro ao testar Supabase:", error.message);

    return res.status(503).json({
      status: "error",
      message: "Falha ao conectar com o Supabase."
    });
  }
});

// Rota para páginas inexistentes
app.use((req, res) => {
  res.status(404).json({
    error: "Rota não encontrada."
  });
});

// Tratamento de erros
app.use((error, req, res, next) => {
  console.error("Erro do servidor:", error);

  res.status(error.status || 500).json({
    error: "Ocorreu um erro interno no servidor."
  });
});

// Inicialização
app.listen(PORT, () => {
  console.log("------------------------------------");
  console.log(" BEMVIVER - BACKEND");
  console.log("------------------------------------");
  console.log(`Servidor ativo na porta ${PORT}`);
  console.log(`API: http://localhost:${PORT}/api`);
  console.log(`Saúde: http://localhost:${PORT}/api/health`);
  console.log(`Supabase: http://localhost:${PORT}/api/supabase/health`);
  console.log("------------------------------------");
});
