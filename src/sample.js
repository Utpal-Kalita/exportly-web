/* The conversation every style is shown with, and what "Try a sample" opens. Written for this site. */
export const SAMPLE = {
  "title": "How compound interest works",
  "source": "Exportly sample conversation",
  "messages": [
    {
      "role": "user",
      "text": "How does compound interest work? Show me the formula, an example with $1,000 and some code."
    },
    {
      "role": "assistant",
      "text": "Interest is **compound** when it earns interest of its own. Each year starts from a slightly larger amount, so the balance grows by a fixed *rate* instead of a fixed sum.\n\n## The formula\n\nFor a starting amount $P$, a yearly rate $r$ and $t$ years, the balance is\n\n$$A = P\\,(1 + r)^t$$\n\nWith simple interest it would only be $P\\,(1 + rt)$. The two start out close together and then drift apart:\n\n| Years | Simple, 5% | Compound, 5% | Difference |\n|:--|--:|--:|--:|\n| 10 | $1,500.00 | $1,628.89 | $128.89 |\n| 20 | $2,000.00 | $2,653.30 | $653.30 |\n| 30 | $2,500.00 | $4,321.94 | $1,821.94 |\n\n## Try it yourself\n\n```python\ndef balance(start, rate, years):\n    \"\"\"Value of a deposit with yearly compounding.\"\"\"\n    return start * (1 + rate) ** years\n\nfor years in (10, 20, 30):\n    print(years, round(balance(1000, 0.05, years), 2))\n```\n\n> A quick check: divide 72 by the rate in percent. At 5% the money doubles in about 14 years.\n\n## What changes the result\n\n1. **Time** matters most, because $t$ is the exponent.\n2. **Rate** comes next:\n   - 1 point more over 30 years turns $4,321.94 into $5,743.49\n   - fees work the same way in reverse\n3. **How often** interest is added makes a smaller difference. Paid $n$ times a year, the balance becomes\n\n$$A = P\\left(1 + \\frac{r}{n}\\right)^{nt}$$\n\nAs $n$ grows without limit this approaches $P\\,e^{rt}$, which for 5% over 30 years is $4,481.69.\n"
    }
  ],
  "notices": []
};
