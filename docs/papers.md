# One paper per student

Numbers were read from the full papers. All four are arXiv preprints.

## Youssef Selim, classification

Essameldin et al., 2025. Arabic Dialect Classification using RNNs, Transformers, and Large Language Models: A Comparative Analysis. https://arxiv.org/abs/2506.19753

- Dataset: QADI, 440,000 tweets in 18 country dialects
- Method: LSTM and GRU, four Arabic or multilingual transformers, and prompting large language models
- Result: MARBERTv2 is best with 65% accuracy and 64% F1. LSTM reaches 52% and 51%
- Limitation: tweets only, and 18 close dialects are hard to separate even for the best model
- For Sahelha: dialect text needs a model trained on dialects, which makes MARBERT the first one to try after the SVM

## Mohamed Kilani, semantic matching

Nacar et al., 2025. GATE: General Arabic Text Embedding for Enhanced Semantic Textual Similarity with Matryoshka Representation Learning and Hybrid Loss Training. https://arxiv.org/abs/2505.24581

- Dataset: Arabic versions of AllNLI and STS for training, the Arabic STS17, STS22 and STS22-v2 tasks for testing
- Method: sentence embeddings trained with Matryoshka and hybrid losses
- Result: the best model averages 69.99 over the three tasks, the AraBERT base model 50.45
- Limitation: few Arabic benchmarks exist beyond sentence similarity, and the model overrates unrelated sentences that share words
- For Sahelha: an Arabic embedding model could replace MiniLM once skills have Arabic names

## Mazen Mahmoud, ranking

Al Awad and Omar, 2026. Developing an Intelligent Job Recommendation System Using Semantic Retrieval and Explainable AI Techniques. https://arxiv.org/abs/2605.27656

- Dataset: 31,262 LinkedIn job postings, metadata only
- Method: weighted mix of TF-IDF and Sentence-BERT scores, filters, optional re-ranking, explanations
- Result: Precision@10 0.8032 and nDCG@10 0.9496 for the best hybrid. In a separate re-ranking test nDCG@10 goes from 0.9666 to 0.9739
- Limitation: relevance labels come from metadata rules, with no human judges
- For Sahelha: it has the same shape as our pipeline, and its limitation is the reason our draft labels must be replaced by human ones

## Marwan Maghraby, data and integration

Hou et al., 2024. Bridging Language and Items for Retrieval and Recommendation: Benchmarking LLMs as Semantic Encoders. https://arxiv.org/abs/2403.03952

- Dataset: Amazon Reviews 2023, more than 570 million reviews and 48 million items
- Method: benchmark of language models as text encoders for recommendation
- Result: how well a model does on general embedding benchmarks (MTEB) says little about how well it recommends
- Limitation: English only, 11 language models and a subset of the product categories
- For Sahelha: an encoder has to be tested on our own request and technician pairs, which is what `pairs.csv` is for
