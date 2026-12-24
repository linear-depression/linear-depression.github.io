---
title: Mavis - an exercise in posttraining a model
description: manim expert 3B and 7B model trained from Qwen Instruct
date: '2026-12-24'
category: training
status: complete
pinned: true
metric: 80% ManimBench
draft: false
ogImage: og/mavis-an-exercise-in-posttraining-a-model.png
---
I recently subscribed to Google's AI Pro plan, which gave me access to a decent amount of compute with an A100 GPU. Coincidentally, I have also been using Neon a lot to make visualizations using [Manim](https://www.manim.community/) for class. From this, I decided to do some posttraining on [Qwen2.5-Coder-3B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct) and [Qwen2.5-Coder-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct), which would, hopefully, give me models that are relatively lightweight to run locally while satisfying my requirement of graduate-level visualizations. In the end, it turned out that while training for coding output is trivial enough as benchmarking was rather easy, creating actual usable visualizations was more than gaming the metrics by writing code that can compile.


> [!summary] Key Finding
> 5 different versions of 3B and 7B, reaching 46.0% (3B) and 80.0% (7B) on ManimBench with 1-retry, respectively. Weights can be found on [https://huggingface.co/linear-depression/Mavis-7B-GGUF](https://huggingface.co/linear-depression/Mavis-7B-GGUF)

![mavis_benchmarks](./_assets/mavis-an-exercise-in-posttraining-a-model/mavis-benchmarks.png)

## 1. Problem description

Training a model to generate visualizations through codegen (through Manim CE) is surprisingly difficult. Compared to standard codegen, which can be verified through standard unit testing, visualizations need to be inspected both through code and the final output, as the model can learn to generate code that compiles cleanly into still images. A few challenges that I came across while running this project include:

- API & Version drift: the model may confuse manimGL (the tool used by 3Blue1Brown) and manim CE, which leads to a mix of functions and objects in both versions that usually lead to compile errors.
- LaTeX Compilation: a single unescaped % leads to compilation error.
- Spatial Defects: code can cleanly compile and exit with status 0, but axes, numbers, bounds,... can spill out of the usual 16:9 frame.
- Mathematical Shortcuts: A script can render perfectly, but cheat on the math (scaling a square uniformly (`Square(side_length=1.5)`) instead of applying a genuine matrix shear (`apply_matrix([[1.5, 0.5], [0, 1]])`))

## 2. Iterations, what worked and what did not 

I started with a curation of Manim datasets, which consisted of a few public Hugging Face repos ([`generaleoley/manim-codegen`](https://huggingface.co/datasets/generaleoley/manim-codegen), [`SuienR/ManimBench-v1`](https://huggingface.co/datasets/SuienR/ManimBench-v1) train split, [`nabin2004/manim-sft`](https://huggingface.co/datasets/nabin2004/manim-sft), [`generative-manim/generative-manim-human-feedback`](https://huggingface.co/datasets/generative-manim/generative-manim-human-feedback)) and synthesized scenes using [Qwen2.5-Coder-32B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-32B-Instruct) for a total of 891 + 178 scenes. Two main benchmarks were used: [ManimBench](https://huggingface.co/datasets/SuienR/ManimBench-v1) and [TheoremExplainBench](https://arxiv.org/abs/2502.19400) for two main objectives: rendering and math understanding. Metrics used: Overall Pass@1, Perfect-Layout, Mean Reward, ManimBench and TheoremExplain. For TheoremExplainBench, I used a held-out STEM eval set with my verifier and a local VLM judge, rather than the paper's full grading rubric. 

The main training loop, which persisted through most of the versions, was base version -> [LoRA](https://arxiv.org/abs/2106.09685) SFT -> LoRA [DPO](https://arxiv.org/abs/2305.18290) / [GRPO](https://arxiv.org/abs/2402.03300) in version 5 -> 1 retry allowed. A VLM judge ([Qwen2.5-VL-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-VL-7B-Instruct)) picks out chosen/rejected pairs and scores the visual metrics. Aside from metrics, each version was made to build 5 scenes, and were later inspected manually to prevent benchmaxxing. 

### Reference: Neon-written ground-truth scenes



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-reference.mp4" type="video/mp4" /></video></figure>



### Stage 0: Base 3B -> DPO v3.1

Initially, I assumed that a small 3B model would do the trick, and the training loop did solid work with respect to the two benchmarks.  **34.4% → 51.1% Pass@1** (**60.0%** with 1-Retry; **82.5%** on TheoremExplainBench), proving the verification loop worked. ManimBench stayed at **28.0% Pass@1**, too fragile for graduate-level educational use.



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage0-3b-dpo-v31.mp4" type="video/mp4" /></video></figure>



Looking at the rendered examples, it was pretty clear that the samples generated weren't ready for any actual work: while the scenes rendered, the model was lazy with the actual visualizations: no actual progression for the Fourier epicycles, no gradient descent, matrix dimension did not change, and the two remaining scenes had out-of-bound and collided assets. From here, I decided to go ahead with a 7B version and see if the increase in model complexity could help with better, more elaborate animations.

### Stage 1: Scaling to 7B

Using the same dataset and training loop, I changed the underlying model to Qwen2.5-Coder-7B-Instruct. The new models, particularly 7B SFT v3, did surprisingly well on TheoremExplainBench (`57.5% → 75.0%`), but regressed on ManimBench (`54.0% → 46.0%`).



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage1-7b-dpo-v3.mp4" type="video/mp4" /></video></figure>



Severe flaws were found on the sample videos: while example 3 and 5 showed cleaner rendering than the previous version, the problem with metrics gaming and asset collision still persisted, which prompted a stricter visual judge.

### Stage 2: VLM-Guided DPO, on both 3B and 7B

In this run, I made two changes: a stricter VLM judge, and a repetition-loop detector to, hopefully, make the models stop gaming the benchmarks. Results became more promising: for the 7B model, **Prompt Alignment rose `3.29 → 3.64` (+0.35)** and overall VLM reached `3.48 → 3.68`, recovering 7B Pass@1 (`53.3% → 58.9%`, ManimBench `+8.0%`) and eliminating repetition loops (`0/90` on both 3B and 7B).

However, after performing diagnostics on the failures from the Stage 1 and Stage 2 DPO models, I found that the models had a tendency of hallucinating the Manim CE API with wrong functions and eventually an audit of the training set revealed rather poor data diversity (**0** `ThreeDScene`, **3** `Table`, **2** `rate_functions`, **0** `apply_matrix`). 



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage2-7b-vlm-dpo.mp4" type="video/mp4" /></video></figure>



The models became less lazy with making animations, but it was still nowhere near usable, especially when certain assets were still colliding and therefore unreadable. At this point, it was pretty clear that synthesizing more data would drastically improve the models' behaviors.

### Stage 3: Data scaling (v4)

I used the same teacher model to generate 960 fresh prompts, 385 of which passed verification and VLM curation as gold (mean VLM **`3.95/5`**, mean reward **`0.942`**). At this point, the results started to become somewhat usable: **Single-shot `SFT v4 7B` jumped `+8.9%` overall (`58.9% → 67.8%`), `+11.1%` Perfect-Layout (`31.1% → 42.2%`), and `+16.0%` on ManimBench (`46.0% → 62.0%` — now `+8.0%` ABOVE Base 7B)** while preserving `75.0%` on TEB. **`VLM-DPO v4 7B + 1-Retry` hit `77.8%` (`70/90`), `52.2%` Perfect-Layout, `74.0%` ManimBench (`68.0%` Perfect-Layout), `82.5%` TEB, and `0` repetition loops.**



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage3-7b-v4.mp4" type="video/mp4" /></video></figure>



This is the first version where the animation made intuitive sense, with the exception of the 5th animation. However, some details were skipped over, such as the values of $\phi$ and step values in examples 3 and 4. The first two animations still showed asset collision to a milder degree.

### Stage 4: Topping up on failure modes (v5)

Audit of stage 3 revealed a consistent error pattern which caused most renders in TheoremExplainBench to have colliding assets (text, axes,...).  I generated 240 more scenes and used GRPO instead of DPO for this version.

Metrics showed a new high: the 1-retry version achieved **`80.0%` on ManimBench (`40/50`, +26% above Base 7B and +34% above SFT v3)** and a new high of **`35.0%` TEB Perfect-Layout**. 



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage4-7b-grpo-v5.mp4" type="video/mp4" /></video></figure>



This version, in my opinion, showed visible regression back to the levels of those of stage 2, where the model exhibited lazy behaviors that were the result of benchmaxxing. This version was done without the inclusion of a VLM judge, which made GRPO discover a shortcut: writing shorter and sparse scripts that compiled safely.

### Stage 5: Fixing aggressive RL behaviors (v5.1)

For this stage, I started from SFT v4 7B, which I considered the cleanest SFT checkpoint, with VLM added back into the GRPO loop for scoring and a few hard-capped guardrails to prevent the model from reward-hacking. On the benchmarks, it posted the highest single-shot Pass@1 (**`68.9%`**), single-shot Perfect-Layout (**`44.4%`**), and VLM layout cleanliness (**`4.32/5`**, recovering to **`6.2`** average objects per scene).



<figure class="media-figure"><video autoplay loop muted playsinline controls preload="metadata"><source src="../../media/mavis-an-exercise-in-posttraining-a-model/mavis-stage5-7b-vlm-grpo-v51.mp4" type="video/mp4" /></video></figure>



While results still looked mostly inferior to v4 DPO, the binary search animation was the cleanest out of all trained models, and reached surprisingly close to the reference piece written by Neon.

## 3. Takeaways

A few things that I learned from this, looking from the angle of an exercise, are:

- It is surprisingly easy for models to learn exploitative behavior, especially when presented with an intermediate proxy metric instead of the actual goal (code compiling instead of high quality animations). It is also surprisingly hard for models to visualize 2D/3D spatial transformations, like the spatial changes in matrix multiplication. 
- After training, while the task is not fully complete in the sense that the animations weren't real-world ready, the results were still very promising for a model of this size. I suspect a 14B model to deliver production-ready results which would be an obvious next step, though that might have certain implications on hardware requirements, which goes against my initial point (to run it on my 16 gigs of RAM on my T480s).

This was a very fun experiment that gave me more understanding on what a posttraining loop actually entails. For now, I'll stop with this project at this mark, and probably will return to it once smaller models make a leap in capabilities. Feliz navidad, próspero año y felicidad.
