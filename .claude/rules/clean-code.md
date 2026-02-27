# Claude Rule: Clean Code Principles

> "Any fool can write code that a computer can understand. Good programmers write code that humans can understand." — Martin Fowler

Clean code is an incremental approach. Write first to complete requirements, then refactor.

## 1. Meaningful Names

- **Never use cryptic abbreviations** — write long, descriptive names
- Names should express the **intent** of the variable, class, or function
- A meaningful name is the first impression — make it count
- Take time to think carefully about names; code is literature

## 2. Functions

- **Keep functions small** — aim for max 10 lines, never exceed 15
- **Single responsibility** — each function does ONE thing
- If the name needs "and", split the function
- Maintain the **same level of abstraction** throughout
- **Separate commands from queries**
- **Limit arguments** — 2-3 max; use an object if more are needed
- **Self-descriptive names** — reading the name should explain what it does

## 3. Classes

- **One responsibility, one class**
- Class name should describe its single task
- Properties and methods should all relate to that one responsibility
- **Don't fear splitting classes** — multiple small classes > one large class
- Bad code comes from fear of creating new classes

## 4. Design Patterns

Apply common patterns where appropriate:

- **Singleton** — single instance management
- **Factory** — object creation abstraction
- **Adapter** — interface compatibility
- **Decorator** — dynamic behavior extension
- **Strategy** — interchangeable algorithms
- **Observer** — event-driven updates

## Default Behavior

When writing code:

- Write to complete requirements first
- Then refactor with these principles
- Clean code is iterative, not first-attempt
