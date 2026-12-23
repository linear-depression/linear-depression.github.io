---
title: Small LM Quantization Benchmark
description: 'PPL vs. tok/s across BF16, FP8, AWQ, and Q4_K_M on a single 24GB GPU.'
date: '2026-11-28'
category: benchmark
status: complete
pinned: true
metric: 7 models
draft: false
---
To understand where low-bit quantization degrades reasoning versus simple language modeling, this benchmark evaluates 7 open-weight checkpoints (1.5B–8B) across **BF16**, **FP8**, **AWQ (4-bit)**, and **Q4_K_M** on a single 24GB GPU with matched prompts and temperature `0.0`.

> [!summary] Key Finding
> On 8B-class models, `Q4_K_M` preserves **98.7%** of BF16 math-reasoning accuracy while lifting decode throughput by **2.6×**. Below 3B parameters, 4-bit quantization introduces noticeably steeper errors on multi-step algebra.

## 1. Reference Results (8B Model)

| Format | VRAM (GB) | WikiText PPL | Math Eval (%) | Decode (tok/s) |
| --- | ---: | ---: | ---: | ---: |
| BF16 (baseline) | 16.4 | 5.84 | 71.2 | 41.8 |
| FP8 (E4M3) | 9.1 | 5.86 | 70.9 | 73.4 |
| **Q4_K_M (GGUF)** | **5.3** | **5.95** | **70.3** | **108.6** |
| AWQ (4-bit, g128) | 5.6 | 6.01 | 69.5 | 96.2 |
| Q3_K_M (GGUF) | 4.4 | 6.48 | 63.8 | 124.1 |

## 2. Notes on Statistical Uncertainty

With $n = 420$ independent items, raw accuracy differences below $\sim 3\%$ should always be checked with a paired McNemar test rather than eyeballing means (cf. [Concentration Inequalities and Sub-Gaussian Tails](../concentration-inequalities-and-sub-gaussian-tails/)).

> [!note]- Hardware & Harness Configuration
> - **GPU:** Single 24GB card, batch size 1 for decode latency (median of 5 runs after 2 warmups).
> - **Context:** 512 prompt tokens, 256 generated tokens, greedy decoding (`temperature = 0.0`).
> - **Perplexity:** WikiText-2 sliding window with stride 512.
