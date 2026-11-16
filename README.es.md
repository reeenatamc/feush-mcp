# FeuSh MCP

**Deja que tu IA trabaje en otra computadora.** Claude Code, Cursor, Codex, VS Code o cualquier cliente MCP puede ejecutar comandos, tomar capturas y pasar archivos en un Windows, macOS o Linux remoto, con un número de 9 dígitos, una clave y el permiso de la persona.

FeuSh es como AnyDesk, pero para la terminal y hecho para IA. La persona comparte su computadora desde la [app FeuSh](https://feush.com/es/) y tú le dices a tu IA qué arreglar. Ella ve cada comando antes de que se ejecute.

```text
Tú:   La PC 611 267 918 no imprime. Clave 7KX-42P. Revísala y avísame antes de cambiar algo.
IA:   exec → Get-Printer, Get-Service Spooler, Get-PrintJob …
      La cola de impresión está detenida y hay 14 trabajos trabados. ¿La reinicio?
```

[Sitio](https://feush.com/es/) · [Documentación](https://feush.com/docs/es/) · [Precios](https://feush.com/es/precios/) · [English](README.md)

## Instalar

Necesitas Node.js 18 o superior. La primera vez descarga el comando oficial `feu` de feush.com y revisa su firma. Si ya tienes `feu` instalado, usa ese.

**Claude Code**

```sh
claude mcp add feush -- npx -y feush-mcp
```

**Cursor, Claude Desktop, Windsurf y otros:**

```json
{
  "mcpServers": {
    "feush": { "command": "npx", "args": ["-y", "feush-mcp"] }
  }
}
```

**Sin Node.js**, instala `feu` y usa `feu mcp` como comando:

```sh
curl -fsSL https://feush.com/install.sh | sh        # macOS y Linux
irm https://feush.com/install.ps1 | iex             # Windows (PowerShell)
```

## Cómo funciona

1. Quien necesita ayuda instala la [app FeuSh](https://feush.com/es/) y toca **Compartir**. Le sale un número de 9 dígitos y una clave que cambia cada vez.
2. Te da el número y la clave. Se los pasas a tu IA en el chat, o pones la clave en `FEU_PASSWORD` al abrir el servidor para que no quede en la conversación.
3. La primera vez que la IA se conecta, FeuSh le pregunta a la persona **«¿Permitir?»**. Nadie entra sin ese sí; si no responde en 60 segundos, se rechaza.
4. La IA trabaja. La persona ve cada comando antes de que se ejecute y puede detener todo cuando quiera. Todo queda en un registro en su computadora.

## Herramientas

| Herramienta | Qué hace |
|---|---|
| `exec` | Ejecuta un comando (PowerShell, cmd, bash o zsh) y devuelve la salida y el código. Hasta 600 s. |
| `screenshot` | Guarda una captura PNG de la otra pantalla. |
| `put` / `get` | Envía o trae un archivo, de hasta 1 GiB, revisando su SHA-256. |
| `computers` | Lista las computadoras guardadas con nombre (`feu book add oficina 611267918`). |
| `disconnect` | Cierra la sesión con una computadora. |
| `guide` | Instrucciones cortas para la IA: recetas seguras y los códigos de error. |

## Seguridad

- **Permiso del otro lado.** Cada conexión nueva necesita el sí de la persona, y puede cortarla cuando quiera.
- **Cifrado de extremo a extremo.** Las computadoras se conectan directo cuando la red lo permite; si no, pasan por un relé que no puede leer nada.
- **Bloqueo contra intentos.** La clave cambia cada vez; tras 20 claves incorrectas, FeuSh no acepta conexiones durante 10 minutos.
- **Binarios firmados.** Este paquete descarga `feu` solo por HTTPS y solo lo ejecuta si la firma coincide con la llave de FeuSh y con el archivo de tu sistema.

## Planes

El plan Gratis no pide cuenta, clave ni tarjeta. Es para ayudar a familia y amigos: hasta 5 computadoras distintas al mes, una abierta a la vez y tu IA en una computadora. [Pro](https://feush.com/es/precios/) (12 USD por persona al mes, o 10 pagando el año) es para técnicos y equipos que cobran por ayudar. Recibir ayuda siempre es gratis.

## Sobre este repositorio

Aquí está el lanzador `npx feush-mcp` (licencia MIT) y la guía de instalación. FeuSh (la app y `feu`) se descarga de [feush.com](https://feush.com/es/). Preguntas: hello@feush.com.
