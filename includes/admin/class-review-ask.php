<?php
/**
 * A request for a review, once Dealroot has shown what it is worth.
 *
 * @package Dealroot
 */

namespace Dealroot\Admin;

use Dealroot\Installer;
use Dealroot\Leads;

defined( 'ABSPATH' ) || exit;

/**
 * Asks the site owner once for a review on WordPress.org: on the overview, after two weeks with
 * a first won deal or ten enquiries. "Later" asks again in a month, the other buttons never.
 */
class Review_Ask {

	const META = 'dealroot_review';

	const URL = 'https://wordpress.org/support/plugin/dealroot/reviews/#new-post';

	/**
	 * Hooks.
	 */
	public function register() {
		add_action( 'dealroot_overview_top', array( $this, 'render' ), 5 );
		add_action( 'admin_post_dealroot_review', array( $this, 'handle' ) );
	}

	/**
	 * Whether to ask the current user now.
	 *
	 * @return bool
	 */
	public static function due() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return false;
		}

		$state = (string) get_user_meta( get_current_user_id(), self::META, true );

		if ( 'done' === $state || ( is_numeric( $state ) && time() < (int) $state ) ) {
			return false;
		}

		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$first = $wpdb->get_var( $wpdb->prepare( "SELECT MIN(created_at) FROM %i WHERE form_plugin <> 'manual'", Installer::table() ) );

		if ( ! $first || strtotime( $first . ' UTC' ) > time() - 14 * DAY_IN_SECONDS ) {
			return false;
		}

		$counts = Leads::status_counts();
		$shown  = ! empty( $counts['won'] ) || array_sum( array_diff_key( $counts, array( 'spam' => 0 ) ) ) >= 10;

		/**
		 * Filters whether Dealroot asks for a review, e.g. off under a white label.
		 *
		 * @param bool $shown Whether to ask.
		 */
		return (bool) apply_filters( 'dealroot_review_ask', $shown );
	}

	/**
	 * The request.
	 */
	public function render() {
		if ( ! self::due() ) {
			return;
		}

		$counts = Leads::status_counts();
		$won    = (int) ( $counts['won'] ?? 0 );
		?>
		<section class="dealroot-panel dealroot-review-ask" aria-labelledby="dealroot-review-title">
			<h2 id="dealroot-review-title"><?php esc_html_e( 'Does Dealroot help you?', 'dealroot' ); ?></h2>
			<p>
				<?php
				echo esc_html(
					$won
						/* translators: %s: number of won deals */
						? sprintf( _n( 'Dealroot has followed %s enquiry to a sale on your site so far.', 'Dealroot has followed %s enquiries to a sale on your site so far.', $won, 'dealroot' ), number_format_i18n( $won ) )
						: __( 'Dealroot has been saving your enquiries with their source for two weeks now.', 'dealroot' )
				);
				echo ' ';
				esc_html_e( 'A short review on WordPress.org helps other businesses find it, and it helps a small team a lot.', 'dealroot' );
				?>
			</p>
			<div class="dealroot-review-ask__actions">
				<?php $this->button( 'done', __( 'Write a review', 'dealroot' ), 'button button-primary', true ); ?>
				<?php $this->button( 'later', __( 'Later', 'dealroot' ), 'button' ); ?>
				<?php $this->button( 'never', __( 'Do not ask again', 'dealroot' ), 'button-link' ); ?>
			</div>
		</section>
		<?php
	}

	/**
	 * One answer.
	 *
	 * @param string $answer done, later or never.
	 * @param string $label  Text.
	 * @param string $classes Classes.
	 * @param bool   $opens  Whether it opens the review form in a new tab.
	 */
	private function button( $answer, $label, $classes, $opens = false ) {
		?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>"<?php echo $opens ? ' target="_blank"' : ''; ?> class="dealroot-review-ask__form">
			<input type="hidden" name="action" value="dealroot_review">
			<input type="hidden" name="answer" value="<?php echo esc_attr( $answer ); ?>">
			<?php wp_nonce_field( 'dealroot_review' ); ?>
			<button type="submit" class="<?php echo esc_attr( $classes ); ?>"><?php echo esc_html( $label ); ?></button>
		</form>
		<?php
	}

	/**
	 * Stores the answer; "Write a review" goes on to WordPress.org.
	 */
	public function handle() {
		check_admin_referer( 'dealroot_review' );

		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You are not allowed to change these settings.', 'dealroot' ), 403 );
		}

		$answer = isset( $_POST['answer'] ) ? sanitize_key( wp_unslash( $_POST['answer'] ) ) : '';

		update_user_meta( get_current_user_id(), self::META, 'later' === $answer ? (string) ( time() + 30 * DAY_IN_SECONDS ) : 'done' );

		if ( 'done' === $answer ) {
			wp_redirect( self::URL ); // phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect -- WordPress.org, not a user-given address.
			exit;
		}

		wp_safe_redirect( admin_url( 'admin.php?page=' . Admin::PAGE ) );
		exit;
	}
}
