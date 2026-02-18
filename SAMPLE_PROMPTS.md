# Sample Prompts for Method CRM MCP Server

## Testing Schema Caching & Discovery

### Basic Schema Discovery (Tests Cache Performance)

```
Show me all available fields in the Customer table with sample values.
```
*First call will be slow (cache miss), second call should be <50ms (cache hit)*

```
What fields are available in the Invoice table? Include sample values.
```

```
Discover the schema for the Item table. What reference fields does it have?
```

### Multi-Table Discovery Workflow

```
I want to create a new invoice. First, show me what fields are available in the Invoice table.
Then help me find the required reference IDs.
```

```
What tables are related to Customer? Check the Customer table schema for any fields
ending in _RecordID and tell me what they reference.
```

---

## Reporting & Analysis Prompts

### Customer Analysis

```
Give me a report of all customers created in the last 30 days. Show their name, email,
phone, and creation date. Sort by creation date descending.
```

```
Find all customers in California and show me their total count. Include company name,
contact name, city, and state.
```

```
Show me customers who have no email address on file. This is a data quality check -
I need their names and phone numbers so we can update our records.
```

```
Generate a customer activity report: find all customers who have had activity records
in the last 7 days. Show customer name, number of activities, and most recent activity date.
```

### Sales & Invoice Analysis

```
Show me all unpaid invoices over $5,000. Include invoice number, customer name,
amount, due date, and days overdue. Sort by amount descending.
```

```
Generate a monthly sales report for January 2026. Show total invoice amounts,
number of invoices, and average invoice value.
```

```
Find all invoices that are past due by more than 30 days. I need customer name,
invoice number, amount, and due date for collections follow-up.
```

```
What's our invoice distribution by status? Count how many invoices are in each status
(Pending, Paid, Overdue, Cancelled).
```

```
Show me the top 10 customers by total invoice value. Include customer name,
total amount invoiced, and number of invoices.
```

### Product/Item Analysis

```
List all products (Items) we sell that are categorized as "Service" items.
Show name, description, sales price, and cost.
```

```
Find all items where the sales price is less than the cost - these might be
pricing errors we need to fix.
```

```
Show me our complete inventory with pricing. For each item, show name, type,
quantity on hand, sales price, and cost. Calculate the profit margin.
```

```
Which items have never been sold? Cross-reference the Item table with invoice
line items to find products with zero sales.
```

### Activity & Task Reporting

```
Show me all open activities assigned to sales reps, grouped by assignee.
Include activity type, subject, customer name, and due date.
```

```
Generate a task completion report: how many activities were completed vs created
this week? Show completion rate by activity type.
```

```
Find all overdue tasks. Show assignee name, task subject, customer,
original due date, and how many days overdue.
```

```
Give me an activity summary by customer: which customers have the most activities
logged? Show customer name and activity count, sorted by count descending.
```

### Multi-Table Analysis (Complex Queries)

```
Customer lifetime value analysis: For each customer, calculate total invoice value,
number of invoices, average invoice amount, and date of first purchase.
Sort by total value descending and show top 20.
```

```
Sales pipeline report: Show all customers with open quotes or proposals
(Activity type = "Quote"). Include customer name, quote date, estimated value,
and assigned sales rep.
```

```
Service delivery analysis: Find all customers who have service-type items on their
invoices. Show customer name, service items purchased, total service revenue,
and number of service transactions.
```

```
Account reconciliation: Find all customers who have invoices but no payment records.
This helps identify outstanding balances. Show customer name, total invoice amount,
and oldest unpaid invoice date.
```

### Time-Based Analysis

```
Quarter-over-quarter growth: Compare total invoice values for Q4 2025 vs Q1 2026.
Show total revenue, invoice count, and percentage change.
```

```
Show me a daily breakdown of new customer acquisitions for the past 30 days.
Create a time series showing date and number of new customers per day.
```

```
Monthly recurring revenue analysis: Find all customers with recurring invoices
(invoices that repeat monthly). Calculate total MRR and list customers by
recurring amount.
```

### Data Quality & Cleanup Reports

```
Find all customers with incomplete contact information. Flag records where
email OR phone is missing. Show name, what's missing, and last modified date.
```

```
Duplicate detection: Find customers with the same company name but different
RecordIDs. This might indicate duplicate entries that need merging.
```

```
Show me all invoices that have line items but no customer assigned.
These are data integrity issues that need fixing.
```

```
Find all activities that are marked as "Completed" but have no completion date.
This is a data consistency check.
```

### Geographic Analysis

```
Customer distribution by state: Count how many customers we have in each state.
Show state code and customer count, sorted by count descending.
```

```
Regional sales analysis: Group customers by state and calculate total invoice
value per state. Show which regions generate the most revenue.
```

```
Find all customers in the New York metro area (NY, NJ, CT). Show company name,
city, state, and total purchase value.
```

### Financial Analysis

```
Aging report: Categorize all unpaid invoices into buckets: Current (0-30 days),
30-60 days, 60-90 days, 90+ days overdue. Show count and total amount in each bucket.
```

```
Profit margin analysis: For items sold, calculate the profit margin
(sales price - cost) / sales price * 100. Show items with margins below 20%
that might need price adjustments.
```

```
Revenue concentration: What percentage of our revenue comes from our top 10 customers?
Calculate total revenue and show the concentration risk.
```

### Trend Analysis

```
Customer churn analysis: Find customers who were active last year (had invoices)
but have had zero activity this year. Show customer name, last invoice date,
and last invoice amount.
```

```
Growing vs declining accounts: Compare each customer's invoice total from
6 months ago vs last 6 months. Flag accounts that have decreased by more than 30%.
```

```
Product trend analysis: Which items have seen increasing sales volume over the
past 3 months? Compare quantities sold month-over-month.
```

---

## Advanced Discovery Workflows

### Building Reports from Scratch

```
I need to build a custom sales dashboard. First, help me understand:
1. What fields are in the Invoice table?
2. What fields are in the Customer table?
3. How do I link them together?
4. What fields show payment status?
Then create a query that shows customer name, invoice total, and payment status.
```

```
I want to analyze our service business. Help me:
1. Find all service-type items in the Item table
2. Discover which customers have purchased these services
3. Calculate total service revenue per customer
4. Identify our top 10 service customers
Walk me through the discovery process and build the queries.
```

### Reference ID Lookups for Data Entry

```
I need to create a new invoice for customer "Acme Corp". First, look up their
Customer RecordID, then show me how to structure the invoice creation.
```

```
Help me add a line item to an invoice. I need:
1. The RecordID for item "Consulting Services"
2. The RecordID for account "Service Revenue"
3. The proper structure for creating the line item
```

---

## Performance Testing Prompts

### Test Schema Cache Hit Rate

```
Run these in sequence to test caching:
1. Get Customer table schema (cache MISS - ~300ms)
2. Get Customer table schema again (cache HIT - <50ms)
3. Get Invoice table schema (cache MISS)
4. Get Invoice table schema again (cache HIT)
5. Wait 11 minutes, then get Customer schema (cache EXPIRED, new MISS)
```

### Stress Test Queries

```
Retrieve all customers (no filters). This tests pagination and large result sets.
```

```
Get all invoices from the past year. This tests query performance with date filters.
```

```
Find all activities across all customers for the last 90 days. This tests
multi-table performance.
```

---

## Testing Edge Cases

### Empty Results

```
Find all customers named "XYZNONEXISTENT123" - this should return an empty result gracefully.
```

### Data Validation

```
Show me the schema for a table called "ThisTableDoesNotExist" - test error handling.
```

### Complex Filters

```
Find customers where: (State = 'CA' OR State = 'NY') AND (Total invoice value > $10,000)
AND (Created in last 6 months). Test complex OData filter syntax.
```

---

## Business Intelligence Prompts

### Executive Dashboard Data

```
Give me key metrics for the executive dashboard:
- Total number of active customers
- Total outstanding invoices (unpaid)
- Total revenue this month vs last month
- Top 5 customers by revenue
- Number of overdue invoices
Compile this into a summary report.
```

### Sales Rep Performance

```
Performance report by sales rep: For each rep, show:
- Number of new customers acquired this quarter
- Total revenue generated
- Number of active opportunities (open quotes/proposals)
- Conversion rate (closed deals / total opportunities)
```

### Customer Health Scoring

```
Create a customer health score based on:
- Recency: When was their last invoice?
- Frequency: How many invoices in past 12 months?
- Monetary: Total invoice value
Identify at-risk customers (no activity in 90+ days).
```

---

## Multi-Step Analysis Workflows

### Complete Sales Analysis

```
I want to do a complete sales analysis. Help me:

1. Discovery Phase:
   - Show me the Invoice table schema
   - Show me the Customer table schema
   - Identify how they're linked

2. Data Collection:
   - Get all invoices from Q1 2026
   - Get customer details for those invoices

3. Analysis:
   - Calculate total revenue
   - Find average deal size
   - Identify top 10 customers
   - Show revenue by month

4. Insights:
   - Which customer segments are growing?
   - What's our month-over-month growth rate?
   - Are there any seasonal patterns?

Walk me through each step and generate the queries.
```

### Customer Segmentation

```
Help me segment our customers:

1. First, discover available fields in Customer and Invoice tables
2. Then segment customers into:
   - Enterprise: >$50K annual revenue
   - Mid-Market: $10K-$50K annual revenue
   - Small Business: <$10K annual revenue
3. For each segment, calculate:
   - Number of customers
   - Average deal size
   - Total segment revenue
4. Identify which segment is most profitable
```

---

## Testing Multi-Tenant Isolation

### Tenant A Prompts

```
[Using production base URL]
Get Customer table schema - should cache with hash df82a9f4...
```

### Tenant B Prompts

```
[Using sandbox base URL]
Get Customer table schema - should cache with DIFFERENT hash (e.g., a1b2c3d4...)
Verify the data is isolated from Tenant A.
```

---

## Admin & Monitoring Prompts

### Cache Management

```
I need to clear the cache for the Customer table because we just added custom fields.
Use the admin invalidation endpoint.
```

```
Warm up the cache for all high-traffic tables (Customer, Invoice, Item, Activity, Contact)
before our peak usage hours.
```

### Health Checks

```
Verify the MCP server is healthy and all authentication is working correctly.
Test the /health endpoint.
```

---

## Tips for Testing

1. **First-time queries**: Run schema discovery queries twice - first will be slow (cache miss), second should be <50ms (cache hit)

2. **Multi-tenant**: Test with different base URLs to verify tenant isolation

3. **Performance**: Monitor response times for cached vs uncached queries

4. **Error handling**: Test with invalid table names, missing fields, etc.

5. **Complex queries**: Build up from simple to complex to verify OData filter syntax

6. **Real-world scenarios**: Use prompts that match actual business reporting needs

---

## Expected Response Times

- **Schema queries (cached)**: <50ms
- **Schema queries (uncached)**: 200-500ms
- **Simple table queries**: 100-300ms
- **Complex filtered queries**: 300-800ms
- **Multi-table analysis**: 1-3 seconds (depending on complexity)

---

## Monitoring Cache Performance

After running these prompts, check console logs for:
- "Schema cache HIT" messages (should be >80% after warmup)
- "Schema cache MISS" messages (first-time queries only)
- Cache invalidation confirmations
- Tenant hash values (verify isolation)
