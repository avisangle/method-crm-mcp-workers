# Quick Test Prompts - Method CRM MCP Server

## 🚀 Quick Start (5 Minutes)

### Test 1: Schema Caching Performance
```
Show me all fields in the Customer table with sample values.
```
Run this **twice** - first call ~300ms (cache miss), second call <50ms (cache hit)

### Test 2: Customer Analysis
```
Show me all customers created in the last 30 days with their email and phone numbers.
```

### Test 3: Invoice Report
```
Find all unpaid invoices over $1,000. Show customer name, amount, and due date.
```

### Test 4: Multi-Table Discovery
```
I need to create a new invoice. First show me what fields the Invoice table has,
then help me look up the customer RecordID for "Acme Corp".
```

---

## 📊 Top 10 Business Reporting Prompts

### 1. Sales Dashboard
```
Give me today's sales metrics: total invoices, total revenue, average deal size,
and number of new customers this week.
```

### 2. Aging Report
```
Show me all overdue invoices grouped by age: 30 days, 60 days, 90+ days.
Include customer name, invoice amount, and days overdue.
```

### 3. Top Customers
```
Who are our top 10 customers by total revenue? Show customer name, total invoice value,
and number of invoices.
```

### 4. Monthly Revenue Trend
```
Compare revenue for the last 3 months. Show total revenue per month and
month-over-month growth percentage.
```

### 5. Customer Health Check
```
Find customers who haven't had any activity in the last 90 days. Show customer name,
last invoice date, and total lifetime value. These might be at-risk accounts.
```

### 6. Product Performance
```
Which products (Items) generated the most revenue last month? Show item name,
quantity sold, total revenue, and profit margin.
```

### 7. Open Tasks Report
```
Show all overdue activities/tasks. Include assignee, customer name, task subject,
and how many days overdue.
```

### 8. Data Quality Audit
```
Find all customers with missing email addresses or phone numbers. Show customer name
and which contact info is missing.
```

### 9. Regional Analysis
```
Break down our customer base by state. Show state, customer count, and total revenue
per state. Sort by revenue descending.
```

### 10. New Customer Acquisition
```
How many new customers did we acquire each week for the last 4 weeks?
Show week-by-week trend.
```

---

## 🔍 Discovery Workflow Test

### Step-by-Step Analysis Example
```
I want to analyze our consulting business. Help me:

1. First, show me what fields are in the Item table
2. Find all items where ItemType is "Service"
3. Look up which customers have purchased these service items
4. Calculate total service revenue per customer
5. Show me the top 5 service customers

Walk me through each step.
```

---

## ⚡ Performance Testing

### Cache Hit Rate Test (Run in Order)
```
1. "Get Customer table schema"           → MISS (~300ms)
2. "Get Customer table schema"           → HIT (<50ms)
3. "Get Invoice table schema"            → MISS (~300ms)
4. "Get Invoice table schema"            → HIT (<50ms)
5. "Get Item table schema"               → MISS (~300ms)
6. "Get Activity table schema"           → MISS (~300ms)
7. "Get Customer table schema again"     → HIT (<50ms)
```
Expected: 3 misses, 4 hits = 57% hit rate (improves to >80% in production)

### Large Dataset Query
```
Retrieve all invoices from the past year. This tests pagination and query performance
with large result sets.
```

---

## 🧪 Edge Cases & Error Handling

### Test Empty Results
```
Find all customers named "NONEXISTENT_CUSTOMER_12345"
```
Should return empty result gracefully, not error.

### Test Invalid Table
```
Show me the schema for a table called "FakeTableThatDoesNotExist"
```
Should return helpful error message.

### Test Complex Filter
```
Find customers where (State = 'CA' OR State = 'NY') AND TotalInvoiceValue > $10000
AND CreatedDate > 2024-01-01
```
Tests OData filter parsing.

---

## 💡 Real-World Scenarios

### Scenario 1: Collections Call List
```
I need to make collection calls. Show me all customers with invoices overdue by
more than 30 days. Include customer name, phone number, total amount due,
oldest invoice date, and how many days overdue. Sort by amount due descending.
```

### Scenario 2: Sales Pipeline Review
```
Show me all customers with open quote/proposal activities. Include customer name,
quote date, estimated value, assigned sales rep, and days since quote was sent.
This is for our weekly pipeline review meeting.
```

### Scenario 3: Inventory Pricing Check
```
Find all items where the sales price is less than the cost. These might be
pricing errors. Show item name, cost, sales price, and the loss per unit.
```

### Scenario 4: Customer Segmentation
```
Segment our customers into three tiers based on lifetime value:
- Platinum: >$50,000
- Gold: $10,000-$50,000
- Silver: <$10,000
Show count and total revenue for each tier.
```

### Scenario 5: Monthly Executive Summary
```
Create an executive summary for last month:
- Total new customers acquired
- Total revenue vs previous month (with % change)
- Top 5 deals closed
- Outstanding receivables (overdue invoices)
- Number of active opportunities
```

---

## 🎯 Testing Specific Features

### Schema Discovery (Tests Cache)
```
What are all the available fields in the [Customer/Invoice/Item/Activity] table?
Include data types and sample values.
```

### Reference ID Lookup
```
I need the RecordID for customer "ABC Company" so I can create an invoice for them.
```

### Multi-Table Join Concept
```
Show me customer names and their invoice totals. I need to understand how Customer
and Invoice tables relate to each other.
```

### OData Filter Testing
```
Test these filters:
- filter=Name eq 'John Smith'
- filter=CreatedDate gt 2024-01-01
- filter=TotalAmount ge 1000
- filter=State in ('CA','NY','TX')
- filter=contains(Email,'@gmail.com')
```

---

## 📈 Advanced Analytics

### Cohort Analysis
```
Compare customers acquired in Q1 2025 vs Q1 2026. For each cohort show:
- Number of customers
- Average first purchase amount
- Average number of purchases
- Total cohort revenue
Which cohort is performing better?
```

### Trend Detection
```
Analyze our weekly invoice volume for the past 12 weeks. Is there an upward trend,
downward trend, or seasonal pattern? Show week-by-week invoice count and total value.
```

### Customer Lifetime Value
```
Calculate customer lifetime value (CLV) for all customers. CLV = total invoice value
divided by number of months as customer. Show top 20 by CLV.
```

---

## 🔧 Admin Operations

### Cache Invalidation
```
We just added custom fields to the Customer table. Please invalidate the Customer
schema cache so the new fields show up.
```

### Cache Warming
```
Warm up the cache for our high-traffic tables (Customer, Invoice, Item, Activity, Contact)
to improve performance during business hours.
```

---

## 📝 Response Format Testing

### Test Markdown Format
```
Show me Customer table schema in markdown format.
```

### Test JSON Format
```
Show me Invoice table schema in JSON format with cache metadata.
```

---

## ✅ Expected Results Reference

| Prompt Type | Expected Response Time | Expected Result |
|-------------|----------------------|-----------------|
| Schema (cached) | <50ms | Full field list with samples |
| Schema (uncached) | 200-500ms | Full field list with samples |
| Simple query | 100-300ms | Filtered result set |
| Complex query | 300-800ms | Aggregated/joined data |
| Lookup | 100-200ms | RecordID value |
| Multi-step analysis | 2-5 seconds | Complete analysis |

---

## 🎬 Recommended Testing Sequence

**First Run** (20 minutes):
1. Schema caching test (Customer table 2x)
2. Simple customer query
3. Invoice aging report
4. Top customers analysis
5. Multi-table discovery workflow

**Daily Testing** (5 minutes):
1. One schema query (test cache)
2. One business report (test OData filters)
3. One lookup (test reference IDs)

**Weekly Deep Test** (1 hour):
- All 10 business reporting prompts
- Performance benchmarks
- Edge cases
- Multi-tenant isolation (if applicable)

---

## 💬 How to Use These Prompts

**With Claude Code (CLI)**:
```bash
# Just paste the prompt as a message
> Show me all fields in the Customer table
```

**With MCP Client**:
```bash
# Use method_tables_fields tool
mcp call method_tables_fields '{"table":"Customer","include_sample_values":true}'
```

**Via API**:
```bash
curl -X POST http://localhost:8787/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"method":"tools/call","params":{"name":"method_tables_fields","arguments":{"table":"Customer"}}}'
```

---

## 🏆 Success Criteria

After running these tests, you should see:
- ✅ Cache hit rate >80% for repeated schema queries
- ✅ Response times <50ms for cached schemas
- ✅ Accurate data returned for all queries
- ✅ Proper error messages for invalid inputs
- ✅ Multi-tenant isolation (if testing with multiple URLs)
- ✅ Console logs showing "Schema cache HIT/MISS" messages

---

## 🐛 Troubleshooting

**Slow schema queries**: First query is always slow (cache miss). Second should be fast.

**No cache hits**: Check `ENABLE_SCHEMA_CACHE` is true in wrangler.toml

**Wrong data**: Verify you're using the correct base URL for your tenant

**Empty results**: Check table names are spelled correctly (case-sensitive)

**Filter errors**: Ensure OData syntax is correct (no `$` prefix for Method CRM)
