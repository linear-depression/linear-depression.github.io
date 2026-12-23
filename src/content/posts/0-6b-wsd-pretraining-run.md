---
title: 0.6B WSD Pretraining Run
description: >-
  Cosine vs. Warmup–Stable–Decay schedules on 40B tokens with cooldown
  ablations.
date: '2026-09-04'
category: training
status: working
pinned: true
metric: loss 2.41
draft: false
---
Working log comparing standard cosine learning-rate decay against **Warmup–Stable–Decay (WSD)** on a 0.6B parameter decoder-only Transformer trained for 40B tokens.

> [!summary] Preliminary Result
> WSD trails cosine by roughly $0.02$–$0.03$ nats during the constant learning-rate plateau, then recovers and beats cosine (`2.41` vs. `2.44` held-out cross-entropy) during the final 15% linear cooldown—while letting you branch new cooldowns from any checkpoint without restarting training.

## Setup

- **Architecture:** 24 layers, $d_{\text{model}} = 1280$, RoPE, RMSNorm, SwiGLU.
- **Optimizer:** AdamW ($\beta_1 = 0.9$, $\beta_2 = 0.95$, weight decay $0.1$, peak LR $6 \times 10^{-4}$).
- **Cooldown:** Linear decay to $0$ over the final $6\text{B}$ tokens (15% of total budget).

> [!note]- Why WSD is Convenient for Small Personal Runs
> Because the learning rate stays constant across the middle of training, any intermediate checkpoint can be cooled down on demand to test a different data mix or compute budget without re-running the full schedule.
