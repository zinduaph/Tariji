
const TermsAndConditions = () => {
    return (
        <main className="min-h-screen bg-white px-6 py-16">
            <article className="mx-auto max-w-4xl text-gray-700">
                <header className="mb-10 mt-13">
                    <h1 className="mb-3 text-3xl font-bold text-orange-500 md:text-4xl">
                        Terms and Conditions
                    </h1>
                    <p className="text-sm text-gray-500">Last updated: December 24, 2026</p>
                </header>

                <p className="mb-6 leading-relaxed">
                    These Terms and Conditions (&quot;Terms&quot;) govern access to and use of Tariji,
                    including its marketplace, seller tools, payment processing, and digital-product
                    delivery services. By creating an account, listing a product, making a purchase,
                    or using Tariji in any other way, you agree to these Terms.
                </p>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">1. About Tariji</h2>
                    <p className="mb-3 leading-relaxed">
                        Tariji is a platform that allows vendors to list and sell digital products to
                        customers. Tariji facilitates payments and provides or coordinates digital
                        delivery. Vendors remain responsible for the products they create, describe,
                        list, price, and deliver.
                    </p>
                    <p className="leading-relaxed">
                        <span className="text-xs lowercase">this platform is not officially registered, but registration will be pursued as the platform continues to grow.</span>
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">2. Vendor accounts and eligibility</h2>
                    <p className="mb-3 leading-relaxed">
                        Vendors must provide accurate information, maintain the security of their
                        account, and comply with applicable laws. You must have the legal right to
                        sell every product you upload and to use all associated names, images,
                        content, trademarks, and licenses.
                    </p>
                    <p className="leading-relaxed">
                        Vendors are responsible for product quality, customer support, refunds,
                        applicable taxes, and accurate descriptions. Illegal, misleading, infringing,
                        malicious, or unauthorized content is prohibited.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">3. Plans and platform commissions</h2>
                    <p className="mb-3 leading-relaxed">
                        Tariji may charge a commission on each completed sale. The commission depends
                        on the vendor&apos;s active plan:
                    </p>
                    <ul className="mb-3 list-disc space-y-2 pl-6">
                        <li><strong>Starter plan:</strong> 10% of each sale.</li>
                        <li><strong>Pro plan:</strong> 3% of each sale.</li>
                    </ul>
                    <p className="leading-relaxed">
                        Commissions and plan benefits may be updated by Tariji. Vendors will be given
                        reasonable notice of a pricing change before it applies to a new sale or
                        subscription period.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">4. Payouts</h2>
                    <p className="mb-3 leading-relaxed">
                        After a sale is successfully processed and eligible for payout, Tariji will
                        aim to send the vendor&apos;s proceeds within 24 hours or less, subject to
                        payment verification, fraud checks, bank or mobile-money delays, and the
                        requirements of the payment providers.
                    </p>
                    <p className="leading-relaxed">
                        If payout volume increases as the platform grows, Tariji may adjust the
                        processing period to up to 48 hours. Vendors are responsible for maintaining
                        accurate payout details and for any fees charged by their payment provider.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">5. Product sales and delivery</h2>
                    <p className="mb-3 leading-relaxed">
                        Tariji does not manufacture, own, verify, or guarantee the quality or
                        suitability of every digital product offered by vendors. Vendors are solely
                        responsible for the accuracy of their listings and the value of what they sell.
                    </p>
                    <p className="leading-relaxed">
                        Tariji&apos;s role is to handle payment payout processing and, where applicable,
                        digital-product delivery. If a customer does not receive an actual product
                        as described or represented by the vendor, Tariji is not responsible; the
                        transaction and product dispute remain the responsibility of the vendor,
                        subject to the refund policies disclosed to the customer.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">6. Refunds and customer disputes</h2>
                    <p className="leading-relaxed">
                        Vendors must clearly state their refund terms and respond to legitimate
                        customer concerns. Tariji may reverse, hold, or refund a payout when required
                        to investigate fraud, unauthorized activity, chargebacks, payment reversals,
                        or a policy breach.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">7. Acceptable use</h2>
                    <p className="leading-relaxed">
                        You may not use Tariji to distribute malware, infringing material, stolen
                        information, deceptive products, unlawful content, or anything that interferes
                        with the platform or another person&apos;s rights. Tariji may suspend or close
                        accounts that violate these Terms or present a security or fraud risk.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">8. Disclaimer and limitation of liability</h2>
                    <p className="leading-relaxed">
                        Tariji is provided on an &quot;as is&quot; and &quot;as available&quot; basis.
                        To the maximum extent permitted by law, Tariji is not liable for indirect,
                        incidental, special, or consequential losses, vendor products, customer claims,
                        loss of profits, or third-party payment or delivery failures.
                    </p>
                </section>

                <section className="mb-8">
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">9. Changes to these Terms</h2>
                    <p className="leading-relaxed">
                        Tariji may update these Terms as its services, legal obligations, or platform
                        policies change. The latest version will be published on this page. Continued
                        use after an update means you accept the revised Terms.
                    </p>
                </section>

                <section>
                    <h2 className="mb-3 text-2xl font-semibold text-gray-900">10. Contact</h2>
                    <p className="leading-relaxed">
                        For questions about these Terms, commissions, payouts, or account restrictions,
                        contact Tariji through the contact page or the support details published on
                        the platform.
                    </p>
                </section>
            </article>
        </main>
    )
}
export default TermsAndConditions;