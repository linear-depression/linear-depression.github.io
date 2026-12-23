---
title: Concentration Inequalities & Sub-Gaussian Tails
description: >-
  Hoeffding, Chernoff, and sub-Gaussian tail bounds derived cleanly from a
  single MGF template.
date: '2026-12-14'
category: math
status: complete
pinned: false
draft: false
---
Most classical tail bounds—Hoeffding, Azuma, and basic Chernoff inequalities—are variations on a single trick: exponentiate the event, apply Markov's inequality, and optimize over a free parameter $\lambda > 0$.

## 1. The Chernoff Template

Let $X$ be a real-valued random variable with mean $\mu = \mathbb{E}[X]$. For any $t > 0$ and $\lambda > 0$, monotonicity of $x \mapsto e^{\lambda x}$ gives

$$
\mathbb{P}(X - \mu \ge t) = \mathbb{P}\!\left(e^{\lambda(X-\mu)} \ge e^{\lambda t}\right) \le e^{-\lambda t}\,\mathbb{E}\!\left[e^{\lambda(X-\mu)}\right].
$$

Taking the infimum over $\lambda > 0$ turns tail estimation into bounding the log moment generating function $\psi_X(\lambda) = \log \mathbb{E}[e^{\lambda(X-\mu)}]$.

> [!definition] Sub-Gaussian Variable
> A zero-mean random variable $X$ is **$\sigma$-sub-Gaussian** (written $X \in \mathrm{SG}(\sigma^2)$) if for every $\lambda \in \mathbb{R}$,
>
> $$
> \mathbb{E}\!\left[e^{\lambda X}\right] \le \exp\!\left(\frac{\lambda^2 \sigma^2}{2}\right).
> $$

## 2. Independent Sums & Hoeffding's Bound

Because moment generating functions factor across independent random variables, sub-Gaussian variance proxies simply add: if $X_1, \dots, X_n$ are independent with $X_i \in \mathrm{SG}(\sigma_i^2)$, then

$$
\sum_{i=1}^n X_i \in \mathrm{SG}\!\left(\sum_{i=1}^n \sigma_i^2\right).
$$

Minimizing $-\lambda t + \frac{1}{2}\lambda^2 \sum_{i=1}^n \sigma_i^2$ at $\lambda^\star = t / \sum_{i=1}^n \sigma_i^2$ immediately yields the two-sided tail bound:

$$
\mathbb{P}\!\left(\left|\frac{1}{n}\sum_{i=1}^n X_i\right| \ge t\right) \le 2 \exp\!\left(-\frac{n^2 t^2}{2\sum_{i=1}^n \sigma_i^2}\right).
$$

> [!proof]- Proof sketch — Bounded variables are sub-Gaussian (Hoeffding's Lemma)
> Suppose $X \in [a, b]$ almost surely with $\mathbb{E}[X] = 0$, and let $\psi(\lambda) = \log \mathbb{E}[e^{\lambda X}]$. Differentiating twice shows that $\psi''(\lambda)$ equals the variance of $X$ under the exponentially tilted measure $d\mathbb{P}_\lambda \propto e^{\lambda X}\,d\mathbb{P}$.
>
> Since any random variable supported on $[a,b]$ has variance at most $\frac{(b-a)^2}{4}$ (by Popoviciu's inequality), we have $\psi''(\lambda) \le \frac{(b-a)^2}{4}$ for all $\lambda \in \mathbb{R}$. Integrating twice from $\psi(0) = \psi'(0) = 0$ gives $\psi(\lambda) \le \frac{\lambda^2 (b-a)^2}{8}$, so $X \in \mathrm{SG}((b-a)^2 / 4)$.

## 3. Practical Takeaway for Benchmarks

When reporting accuracy on an evaluation set of $n$ independent binary items ($X_i \in \{0,1\}$, so $\sigma_i = \frac{1}{2}$), Hoeffding gives a distribution-free confidence radius $\varepsilon = \sqrt{\frac{\log(2/\delta)}{2n}}$. See [Small LM Quantization Benchmark](../small-lm-quantization-benchmark/) for how this affects small empirical eval comparisons.
